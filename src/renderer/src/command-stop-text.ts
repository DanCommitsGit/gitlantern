import { countOf } from '../../shared/count-text'
import type { Operation, Pause } from '../../shared/repository-types'
import type { RunningCommand } from '../../shared/rebase-command'

export type CommandPause = Extract<Pause, { why: 'command' }>

// What the banner and the output dialog say about the command a rebase is running or stopped at.

const SHOWN_COMMAND_LENGTH = 40

export function shortCommand(command: string): string {
    return command.length <= SHOWN_COMMAND_LENGTH ? command : `${command.slice(0, SHOWN_COMMAND_LENGTH)}…`
}

function afterText(after: { shortHash: string; summary: string } | null, withSummary: boolean): string {
    if (after === null) return ' before the first commit'
    return withSummary ? ` after ${after.shortHash} ${after.summary}` : ` after ${after.shortHash}`
}

/** Such as "npm test failed after 437c4d3". `changedCount` counts the files with changes to commit or restore. */
export function commandStopTitle(pause: CommandPause, changedCount: number, withSummary = false): string {
    const command = shortCommand(pause.command)
    const after = afterText(pause.after, withSummary)
    switch (pause.outcome) {
        case 'failed':
            return `${command} failed${after}`
        case 'stopped':
            return `${command} was stopped${after}`
        case 'left-changes': {
            if (changedCount === 0) return `stopped after ${command}`
            return `${command} changed ${countOf(changedCount, 'file')}${after}`
        }
        case 'unknown':
            return `stopped at ${command}${after}`
    }
}

export function runningCommandText(running: RunningCommand | null, withSummary = true): string {
    if (running === null) return 'Running commands'
    return `Running ${shortCommand(running.command)}${afterText(running.after, withSummary)}`
}

export function runningDetails(operation: Operation): string[] {
    const running = operation.running?.command ?? null
    const place = running === null || running.count < 2 ? [] : [`${running.number} of ${running.count}`]
    return [runningCommandText(running), ...place]
}

export function leftChangesText(changedCount: number): string {
    return `Commit or restore ${changedCount === 1 ? 'it' : 'them'} to continue`
}
export const RUN_AGAIN_BLOCKED_TEXT = 'Commit or restore your changes first'
