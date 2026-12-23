import { hasCommands, runningCommands, type RebaseCommands } from '../../shared/rebase-command'
import type { RebaseLine } from '../../shared/rebase-list'
import type { ListLine } from './rebase-list-lines'
import { runsOf } from './rebase-list-request'

// The commands added to a list that isn't started yet. They are kept beside its lines, each with the commit it runs
// after, so that moving or listing the commits again takes the commands along.

export interface ListCommand {
    id: string
    command: string
    // null for a command that runs before the oldest row.
    afterHash: string | null
}

export interface ListCommands {
    // Commands after the same commit run in this order.
    commands: ListCommand[]
    afterEveryCommit: string | null
}

export type ListCommandAction =
    | { type: 'add-command'; id: string; command: string; afterHash: string | null }
    | { type: 'set-command-after-every'; command: string | null }
    // `gap` counts in the rows with the commands among them, oldest first.
    | { type: 'move-command'; id: string; gap: number }
    | { type: 'step-command'; id: string; step: 1 | -1 }

// The last line of each run, which is where a command of any line of the run goes.
function runEnds(lines: readonly ListLine[]): Map<string, string> {
    return new Map(
        runsOf(lines).flatMap(({ target, folded }) => {
            const members = [target, ...folded]
            const end = members.at(-1)!.commitHash
            return members.map((member): [string, string] => [member.commitHash, end])
        })
    )
}

/** The lines, oldest first, with each command as a row after its commit's squash and fixup rows. */
export function commandRows(lines: readonly ListLine[], commands: readonly ListCommand[]): ListLine[] {
    const order = lines.map((line) => line.commitHash)
    const ends = runEnds(lines)
    const rowsAfter = new Map<string | null, ListLine[]>()
    // A command whose commit isn't listed has no row.
    const listed = commands.filter(({ afterHash }) => afterHash === null || order.includes(afterHash))
    for (const { id, command, afterHash } of listed.toSorted(
        (first, second) => order.indexOf(first.afterHash ?? '') - order.indexOf(second.afterHash ?? '')
    )) {
        const anchor = lines.find((line) => line.commitHash === afterHash)
        const isSkipped = anchor?.kind === 'commit' && anchor.action === 'drop'
        const place = afterHash === null ? null : (ends.get(afterHash) ?? afterHash)
        const row: ListLine = {
            kind: 'command',
            commitHash: id,
            text: command,
            command,
            added: { afterHash, isSkipped }
        }
        rowsAfter.set(place, [...(rowsAfter.get(place) ?? []), row])
    }
    return [
        ...(rowsAfter.get(null) ?? []),
        ...lines.flatMap((line) => [line, ...(rowsAfter.get(line.commitHash) ?? [])])
    ]
}

/** Whether a row is a command that was added to the list, which can be moved. */
export function isAddedCommand(line: ListLine): boolean {
    return line.kind === 'command' && line.added !== undefined
}

/** The commands with `id` moved to the gap before index `gap` of `rows`, which `commandRows` made. */
function movedCommand(
    commands: readonly ListCommand[],
    rows: readonly ListLine[],
    id: string,
    gap: number
): ListCommand[] {
    const moved = commands.find((command) => command.id === id)!
    const commitBefore = rows
        .slice(0, gap)
        .findLast((line) => line.kind === 'merge' || (line.kind === 'commit' && line.action !== 'drop'))
    const rowAfter = rows.slice(gap).find((line) => line.commitHash !== id)
    const others = commands.filter((command) => command.id !== id)
    const beforeIndex = others.findIndex((command) => command.id === rowAfter?.commitHash)
    others.splice(beforeIndex < 0 ? others.length : beforeIndex, 0, {
        ...moved,
        afterHash: commitBefore?.commitHash ?? null
    })
    return others
}

// One place toward the newest row when `step` is 1. A squash or fixup group counts as one place.
function steppedCommand(
    commands: readonly ListCommand[],
    lines: readonly ListLine[],
    id: string,
    step: 1 | -1
): ListCommand[] {
    const ends = new Set(runEnds(lines).values())
    const places = [null, ...lines.map((line) => line.commitHash).filter((hash) => ends.has(hash))]
    const rows = commandRows(lines, commands)
    const index = rows.findIndex((row) => row.commitHash === id)
    const current = rows.slice(0, index).filter((row) => ends.has(row.commitHash)).length
    const next = current + step
    if (next < 0 || next >= places.length) return [...commands]
    const moved = commands.find((command) => command.id === id)!
    return [...commands.filter((command) => command.id !== id), { ...moved, afterHash: places[next] }]
}

export function editCommands(
    state: ListCommands & { lines: ListLine[] },
    action: ListCommandAction
): ListCommands {
    const { commands, afterEveryCommit, lines } = state
    switch (action.type) {
        case 'add-command': {
            const { id, command, afterHash } = action
            return { commands: [...commands, { id, command, afterHash }], afterEveryCommit }
        }
        case 'set-command-after-every':
            return { commands, afterEveryCommit: action.command }
        case 'move-command':
            return {
                commands: movedCommand(commands, commandRows(lines, commands), action.id, action.gap),
                afterEveryCommit
            }
        case 'step-command':
            return { commands: steppedCommand(commands, lines, action.id, action.step), afterEveryCommit }
    }
}

/** The commands that run when `lines` are run. */
export function requestCommands(
    { commands, afterEveryCommit }: ListCommands,
    lines: readonly RebaseLine[]
): RebaseCommands {
    const placed = commands.map(({ command, afterHash }) => ({ command, afterHash }))
    return runningCommands(lines, { placed, afterEveryCommit })
}

export function willRunCommands(state: ListCommands, lines: readonly RebaseLine[]): boolean {
    return hasCommands(requestCommands(state, lines))
}
