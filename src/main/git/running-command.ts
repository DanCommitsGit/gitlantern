// Which command of a rebase is running or ran last, read from git's lists and the command's files.
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { CommandOutput, RunningCommand } from '../../shared/rebase-command'
import { readGitFile } from './read-git-file'
import { readShortCommit } from './read-short-commit'
import { commandOfLine, readCommandRun } from './rebase-command'
import { commitLineCount, parseTodo, readTodo, type TodoLine } from './rebase-todo'
import type { GitRepository } from './run-git'

/** What to show for an `exec` line: the command someone chose, without the setup step GitLantern puts in front. */
export function shownCommand(argument: string): string {
    return commandOfLine(argument) ?? argument
}

export function doneFileOf(gitFolder: string): string {
    return join(gitFolder, 'rebase-merge', 'done')
}

/** The last command of the rebase whose files are in `folder`, with what it printed, or null when there is none. */
export async function readLastCommand(gitFolder: string, folder: string): Promise<CommandOutput | null> {
    const run = await readCommandRun(folder, doneFileOf(gitFolder))
    if (run === null) return null
    const line = parseTodo((await readGitFile(folder, 'command-done')) ?? '').at(-1)
    return line === undefined ? null : { command: shownCommand(line.argument), ...run }
}

function isAlive(processId: number): boolean {
    try {
        process.kill(processId, 0)
        return true
    } catch (error) {
        return (error as NodeJS.ErrnoException).code === 'EPERM'
    }
}

// Whether the command's own shell is still there, as after a restart of GitLantern while a command runs.
async function isCommandAlive(gitFolder: string, folder: string): Promise<boolean> {
    if ((await readCommandRun(folder, doneFileOf(gitFolder))) === null) return false
    // A stopped command writes no exit code, and Windows can give its process id to another program.
    if (existsSync(join(folder, 'command-exit')) || existsSync(join(folder, 'command-stop'))) return false
    // shortcut: a command ended some other way, such as by a restart of the computer, reads as running while another
    // program has its process id. Compare process start times if that shows up.
    // Git's shell on Windows has process ids of its own.
    const processId =
        (await readGitFile(folder, 'command-winpid')) || (await readGitFile(folder, 'command-pid'))
    return processId !== null && processId !== '' && isAlive(Number(processId))
}

/** Lists which lines of git's `done` list are a command run again from GitLantern, by their index. */
export const RERUNS_FILE = 'command-reruns'

// git writes a command it runs again as another line, directly after the line it failed at.
function commandCount(lines: TodoLine[], reruns: ReadonlySet<number> = new Set()): number {
    return lines.filter(
        (line, index) =>
            line.command === 'exec' && !reruns.has(index) && line.argument !== lines[index - 1]?.argument
    ).length
}

/** The command git is at in a rebase that is running one, from git's lists. */
export async function readRunningCommand(
    repository: GitRepository,
    gitFolder: string,
    folder: string
): Promise<RunningCommand | null> {
    const done = await readTodo(gitFolder, 'done')
    const line = done.at(-1)
    if (line?.command !== 'exec') return null
    const left = await readTodo(gitFolder, 'git-rebase-todo')
    const reruns = (await readGitFile(folder, RERUNS_FILE))?.split('\n').filter(Boolean).map(Number)
    const number = commandCount(done, new Set(reruns))
    return {
        command: shownCommand(line.argument),
        after: commitLineCount(done) > 0 ? await readShortCommit(repository, 'HEAD') : null,
        number,
        count: number + commandCount(left)
    }
}

/** The command that is running, or null when none is. `folder` holds GitLantern's files for the rebase. */
export async function readLiveCommand(
    repository: GitRepository,
    gitFolder: string,
    folder: string
): Promise<RunningCommand | null> {
    return (await isCommandAlive(gitFolder, folder))
        ? readRunningCommand(repository, gitFolder, folder)
        : null
}
