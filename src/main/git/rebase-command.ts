// A command run between the commits of a rebase. Git runs it from an `exec` line of its list, with a setup step in
// front that writes the command's output and exit code to files GitLantern can read.
import { execFile } from 'node:child_process'
import { existsSync } from 'node:fs'
import { open, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { promisify, stripVTControlCharacters } from 'node:util'
import { commandGroupName } from './command-groups'
import { withoutOverwrittenText } from './progress-lines'
import { runGit, type Git } from './run-git'
import { loadWindowsJobs } from './windows-jobs'

const runProgram = promisify(execFile)

// Enough to show a long test run's failures, which come last.
const MAX_SHOWN_OUTPUT_BYTES = 256 * 1024

// Run by git's shell before each command. It does nothing when the rebase is continued outside GitLantern,
// where GITLANTERN_COMMAND_SETUP is empty.
const SETUP = [
    'gitlantern_folder=$GITLANTERN_COMMAND_FOLDER',
    'rm -f "$gitlantern_folder/command-exit" "$gitlantern_folder/command-stop" "$gitlantern_folder/command-pid"',
    'rm -f "$gitlantern_folder/command-winpid" "$gitlantern_folder/command-grouped"',
    'cat "$GITLANTERN_COMMAND_DONE" >"$gitlantern_folder/command-done"',
    'echo $$ >"$gitlantern_folder/command-pid"',
    // Empty outside Windows.
    'cat /proc/$$/winpid >"$gitlantern_folder/command-winpid" 2>/dev/null',
    'trap \'echo $? >"$gitlantern_folder/command-exit"\' EXIT',
    // Waits, for about 3 seconds at most, until GitLantern has tried to put the shell in a job (see command-groups.ts).
    'if [ -f "$gitlantern_folder/command-grouping" ]; then',
    'read -r gitlantern_id 2>/dev/null <"$gitlantern_folder/command-winpid"',
    'gitlantern_deadline=$((SECONDS + 3))',
    'until read -r gitlantern_grouped 2>/dev/null <"$gitlantern_folder/command-grouped" &&',
    '[ "$gitlantern_grouped" = "$gitlantern_id" ]; do',
    'if [ $SECONDS -gt $gitlantern_deadline ]; then rm -f "$gitlantern_folder/command-grouping"; break; fi',
    'sleep 0.02',
    'done',
    'fi',
    // The command gets none of the settings GitLantern runs the rebase with, can't wait for an editor or a password,
    // and finds its repository from the folder it is in, without the GIT_DIR git sets in a linked worktree.
    'unset GIT_DIR GIT_WORK_TREE GIT_CONFIG_PARAMETERS GITLANTERN_REBASE_ID',
    'unset GITLANTERN_COMMAND_SETUP GITLANTERN_COMMAND_FOLDER GITLANTERN_COMMAND_DONE',
    'export GIT_EDITOR=false GIT_SEQUENCE_EDITOR=false GIT_TERMINAL_PROMPT=0',
    'exec >"$gitlantern_folder/command-output" 2>&1'
].join('\n')

const LINE_START = 'eval "$GITLANTERN_COMMAND_SETUP"; eval '

// Prints the Windows process id of the shell process in $1 and of each process it started. Git for Windows' shell
// breaks the parent links Windows keeps, so only the shell's own list of processes holds them all.
const LIST_WINDOWS_PROCESSES = [
    '!list() { waiting=$1;',
    'while [ -n "$waiting" ]; do set -- $waiting; id=$1; shift; waiting=$*;',
    'read -r windows_id 2>/dev/null </proc/$id/winpid && echo $windows_id;',
    'for entry in /proc/[0-9]*; do',
    'read -r parent 2>/dev/null <$entry/ppid && [ "$parent" = "$id" ] && waiting="$waiting ${entry#/proc/}";',
    'done; done; true; }; list'
].join(' ')

/** What goes after `exec` in the rebase list to run `command`, which must have no `commandProblem`. */
export function commandLine(command: string): string {
    return `${LINE_START}'${command.replaceAll("'", `'\\''`)}'`
}

/** The command in an `exec` line that `commandLine` made, or null for any other line. */
export function commandOfLine(line: string): string | null {
    if (!line.startsWith(`${LINE_START}'`) || !line.endsWith("'")) return null
    return line.slice(LINE_START.length + 1, -1).replaceAll(`'\\''`, "'")
}

// A line `commandLine` made, wherever git quotes it in what it prints.
const PRINTED_LINE = /eval "\$GITLANTERN_COMMAND_SETUP"; eval '(?:'\\''|[^'\n])*'/g

/** What git printed, with each command written as it was chosen. */
export function withShownCommands(output: string): string {
    return output.replace(PRINTED_LINE, (line) => commandOfLine(line) ?? line)
}

/**
 * The variables for a git command that can run a command from the list. `folder` receives the command's files, and
 * `doneFile` is the rebase's `rebase-merge/done`.
 */
export function commandEnvironment(folder: string, doneFile: string): NodeJS.ProcessEnv {
    return {
        GITLANTERN_COMMAND_SETUP: SETUP,
        GITLANTERN_COMMAND_FOLDER: folder.replaceAll('\\', '/'),
        GITLANTERN_COMMAND_DONE: doneFile.replaceAll('\\', '/')
    }
}

export interface CommandRun {
    /** The end of what the command has printed. */
    output: string
    /** Null while the command runs, when it was stopped, and when it replaced the shell with `exec`. */
    exitCode: number | null
    wasStopped: boolean
}

async function readText(filePath: string): Promise<string | null> {
    try {
        return await readFile(filePath, 'utf8')
    } catch {
        return null
    }
}

async function readEnd(filePath: string): Promise<string> {
    let file
    try {
        file = await open(filePath)
    } catch {
        return ''
    }
    try {
        const { size } = await file.stat()
        const length = Math.min(size, MAX_SHOWN_OUTPUT_BYTES)
        const { buffer, bytesRead } = await file.read(Buffer.alloc(length), 0, length, size - length)
        return buffer.toString('utf8', 0, bytesRead)
    } finally {
        await file.close()
    }
}

/**
 * The command the rebase ran last. Call it after a git command GitLantern ran with `commandEnvironment`, or while
 * one runs: once the rebase has finished and `doneFile` is gone, the files are taken as that git run's. Null when no
 * command has run, or when `doneFile` shows the rebase has gone on since, as after `git rebase --continue` in a
 * terminal.
 */
export async function readCommandRun(folder: string, doneFile: string): Promise<CommandRun | null> {
    const [done, doneAtStart] = await Promise.all([
        readText(doneFile),
        readText(join(folder, 'command-done'))
    ])
    if (doneAtStart === null || (done !== null && done !== doneAtStart)) return null
    const exitCode = await readText(join(folder, 'command-exit'))
    return {
        output: withoutOverwrittenText(
            stripVTControlCharacters(await readEnd(join(folder, 'command-output')))
        ),
        exitCode: exitCode === null || exitCode.trim() === '' ? null : Number(exitCode),
        wasStopped: exitCode === null && existsSync(join(folder, 'command-stop'))
    }
}

async function windowsProcesses(git: Git, shellId: string): Promise<string[]> {
    const result = await runGit({
        ...git,
        gitArguments: [
            '-c',
            `alias.gitlantern-processes=${LIST_WINDOWS_PROCESSES}`,
            'gitlantern-processes',
            shellId
        ]
    })
    return result.stdout.toString().split(/\s+/).filter(Boolean)
}

async function unixProcesses(shellId: string): Promise<string[]> {
    const { stdout } = await runProgram('ps', ['-A', '-o', 'pid=', '-o', 'ppid='])
    const rows = stdout.split('\n').map((row) => row.trim().split(/\s+/))
    if (!rows.some((row) => row[0] === shellId)) return []
    const found = [shellId]
    for (const parent of found) {
        found.push(...rows.filter((row) => row[1] === parent).map((row) => row[0] ?? ''))
    }
    return found
}

async function markStopped(folder: string): Promise<void> {
    await writeFile(join(folder, 'command-stop'), '')
}

async function stopWindowsCommand(git: Git, folder: string, shellId: string): Promise<boolean> {
    const jobs = await loadWindowsJobs()
    const windowsId = (await readText(join(folder, 'command-winpid')))?.trim()
    if (jobs !== null && windowsId !== undefined) {
        const groupName = commandGroupName(folder, windowsId)
        if (jobs.has(groupName)) {
            await markStopped(folder)
            if (jobs.end(groupName)) return true
        }
    }
    // Without a job, only the processes git's shell lists are ended. `/T` would also end the ones Windows lists under
    // them by parent id, and Windows reuses those ids.
    const ids = await windowsProcesses(git, shellId)
    if (ids.length === 0) return false
    await markStopped(folder)
    const taskkill = join(process.env['SystemRoot'] ?? 'C:\\Windows', 'System32', 'taskkill.exe')
    // taskkill fails when one of the processes has already ended, after ending the others.
    await runProgram(taskkill, ['/F', ...ids.flatMap((id) => ['/PID', id])]).catch(() => undefined)
    return true
}

async function stopUnixCommand(folder: string, shellId: string): Promise<boolean> {
    const ids = await unixProcesses(shellId)
    if (ids.length === 0) return false
    await markStopped(folder)
    for (const id of ids) {
        try {
            process.kill(Number(id), 'SIGKILL')
        } catch {
            // The process has already ended.
        }
    }
    return true
}

/**
 * Ends the command that is running and everything it started, so git sees a failed command and stops the rebase.
 * `git` must be the one running the rebase. Returns false when no command is running.
 */
export async function stopCommand(git: Git, folder: string, doneFile: string): Promise<boolean> {
    // A command that replaced its shell with `exec` writes no exit code, so the rebase must still be at its line.
    const done = await readText(doneFile)
    if (done === null || done !== (await readText(join(folder, 'command-done')))) return false
    if (existsSync(join(folder, 'command-exit'))) return false
    const shellId = (await readText(join(folder, 'command-pid')))?.trim()
    if (shellId === undefined || !/^\d+$/.test(shellId)) return false
    return process.platform === 'win32'
        ? stopWindowsCommand(git, folder, shellId)
        : stopUnixCommand(folder, shellId)
}
