import { appendFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { commandProblem } from '../../shared/rebase-command'
import { readGitFile } from './read-git-file'
import { readRebaseFolder } from './rebase-messages'
import { commandLine } from './rebase-command'
import { parseTodo, readTodo } from './rebase-todo'
import { RERUNS_FILE, shownCommand } from './running-command'
import { readGitOutput, type GitRepository } from './run-git'

/**
 * Makes `command` the next thing the stopped rebase runs, in place of the line of the command that stopped it when git
 * has that line to run again. `git rebase --continue` then runs it.
 */
export async function queueCommand(
    repository: GitRepository,
    gitFolder: string,
    command: string
): Promise<void> {
    if (commandProblem(command) !== null) throw new Error('A command is one line of text')
    // git refuses to carry on over changed files, and would keep the line added here.
    const changes = await readGitOutput(repository, [
        '--no-optional-locks',
        'status',
        '--porcelain',
        '--untracked-files=no'
    ])
    if (changes !== '') throw new Error('Commit or restore your changes before running the command again')

    const done = await readTodo(gitFolder, 'done')
    const stopped = done.at(-1)
    if (stopped?.command !== 'exec') throw new Error('No command has stopped the rebase')
    const folder = await readRebaseFolder(gitFolder)
    // The line git is about to add to `done` is this one run again, not another command.
    if (folder !== null) await appendFile(join(folder, RERUNS_FILE), `${done.length}\n`)
    const todoFile = join('rebase-merge', 'git-rebase-todo')
    const lines = ((await readGitFile(gitFolder, todoFile)) ?? '').split('\n')
    const nextIndex = lines.findIndex((line) => line.trim() !== '' && !line.startsWith('#'))
    const next = nextIndex < 0 ? undefined : parseTodo(lines[nextIndex])[0]
    // With rebase.rescheduleFailedExec, the line that stopped the rebase is next again.
    const isQueued = next?.command === 'exec' && next.argument === stopped.argument
    // A command typed in a terminal stays as typed when it isn't changed.
    const line =
        command === shownCommand(stopped.argument)
            ? `exec ${stopped.argument}`
            : `exec ${commandLine(command)}`
    if (isQueued) lines[nextIndex] = line
    else lines.unshift(line)
    await writeFile(join(gitFolder, todoFile), lines.join('\n'))
}
