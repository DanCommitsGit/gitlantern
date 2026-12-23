// Commands that run between the commits of a rebase, as `git rebase -x` does.
import type { RebaseLine } from './rebase-list'
import type { ShortCommit } from './repository-types'

/** Why a command can't run during a rebase, or null when it can. A line of git's rebase list holds one command. */
export function commandProblem(command: string): 'empty' | 'several-lines' | null {
    if (command.trim() === '') return 'empty'
    return /[\r\n\0]/.test(command) ? 'several-lines' : null
}

/** A command that runs after a commit of the list, or before the first commit when `afterHash` is null. */
export interface PlacedCommand {
    afterHash: string | null
    command: string
}

export interface RebaseCommands {
    // Commands after the same commit run in this order.
    placed: PlacedCommand[]
    afterEveryCommit: string | null
}

/**
 * The commands that would run with `lines`. A command doesn't run while the commit it follows is dropped or not
 * listed.
 */
export function runningCommands(lines: readonly RebaseLine[], commands: RebaseCommands): RebaseCommands {
    const applied = new Set(
        lines.flatMap((line) => (line.kind === 'commit' && line.action === 'drop' ? [] : [line.commitHash]))
    )
    return {
        placed: commands.placed.filter(({ afterHash }) => afterHash === null || applied.has(afterHash)),
        afterEveryCommit: commands.afterEveryCommit
    }
}

export function hasCommands(commands: RebaseCommands | undefined): boolean {
    return commands !== undefined && (commands.placed.length > 0 || commands.afterEveryCommit !== null)
}

/** The command a rebase is running now. */
export interface RunningCommand {
    command: string
    // The commit it runs after, or null when no commit has been applied yet.
    after: ShortCommit | null
    // Its place among the commands the rebase runs, counting from 1, and how many there are.
    number: number
    count: number
}

/** What the last command of a rebase printed and how it ended. */
export interface CommandOutput {
    command: string
    output: string
    // Null while the command runs, when it was stopped, and when it replaced the shell with `exec`.
    exitCode: number | null
    wasStopped: boolean
}
