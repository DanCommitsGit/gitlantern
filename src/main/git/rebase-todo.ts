import { join } from 'node:path'
import { readGitFolders } from './git-folders'
import { readGitFile } from './read-git-file'
import type { GitRepository } from './run-git'

export interface TodoLine {
    // The full command name, also for a line written with the one-letter form.
    command: string
    // Everything after the command, such as the shell command of an exec line.
    argument: string
    // The first full commit hash in the argument, or null. Always null for a shell command.
    commitHash: string | null
}

export const SHORT_COMMANDS: Record<string, string> = {
    p: 'pick',
    r: 'reword',
    e: 'edit',
    s: 'squash',
    f: 'fixup',
    x: 'exec',
    b: 'break',
    m: 'merge',
    d: 'drop',
    l: 'label',
    t: 'reset',
    u: 'update-ref'
}

const COMMIT_COMMANDS = ['pick', 'reword', 'edit', 'squash', 'fixup', 'merge']

export function parseTodo(text: string): TodoLine[] {
    return text
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '' && !line.startsWith('#'))
        .map((line) => {
            const [word] = line.split(/\s/, 1)
            const argument = line.slice(word.length).trim()
            const command = SHORT_COMMANDS[word] ?? word
            const commitHash =
                command === 'exec'
                    ? null
                    : (argument.split(/\s+/).find((part) => /^[0-9a-f]{40,}$/.test(part)) ?? null)
            return { command, argument, commitHash }
        })
}

/** The lines of a stopped rebase's list: the ones git has run (`done`) or still has to run. */
export async function readTodo(gitFolder: string, name: 'done' | 'git-rebase-todo'): Promise<TodoLine[]> {
    return parseTodo((await readGitFile(gitFolder, join('rebase-merge', name))) ?? '')
}

export function commitLineCount(lines: TodoLine[]): number {
    return lines.filter((line) => COMMIT_COMMANDS.includes(line.command)).length
}

/** Whether a line of git's list names a commit or merge, one it drops included. */
export function namesCommit({ command, argument }: TodoLine): boolean {
    if (command === 'merge') return /^-[Cc] /.test(argument)
    return command === 'drop' || COMMIT_COMMANDS.includes(command)
}

/** Whether a stopped rebase still has a shell command to run, which can take any length of time. */
export async function hasExecLeft(repository: GitRepository): Promise<boolean> {
    const [gitFolder] = await readGitFolders(repository)
    return (await readTodo(gitFolder, 'git-rebase-todo')).some((line) => line.command === 'exec')
}
