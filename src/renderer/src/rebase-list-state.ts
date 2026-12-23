import type { RebaseList, RebaseListRow } from '../../shared/rebase-list'
import { editList, selectionOf, type ListEditAction, type ListEditState } from './list-edit-state'
import { editCommands, type ListCommandAction, type ListCommands } from './rebase-list-commands'
import {
    openedArrangement,
    openingLinesOf,
    rearranged,
    type Arrangement,
    type ListLine
} from './rebase-list-lines'

export interface RebaseListState extends ListEditState, Arrangement, ListCommands {
    list: RebaseList
    // The list with no place picked to rebase onto: the commit below its oldest row, that row and the opening lines.
    stay: { baseHash: string | null; oldestHash: string; openingLines: ListLine[] }
    // The oldest pushed commit among those left off a list rebased onto another place, and where it was pushed.
    removedPushed: { commitHash: string; remote: string } | null
}

export type RebaseListAction =
    // A list just read. `selectHash` is the row to select, when the list has it.
    | { type: 'loaded'; list: RebaseList; selectHash?: string }
    // The same list read with more rows at its old end.
    | { type: 'older'; list: RebaseList }
    // The same branch read again, onto another place or with other commits, keeping what was changed.
    | { type: 'relisted'; list: RebaseList }
    | ListCommandAction
    | ListEditAction

function withRows(
    known: ReadonlyMap<string, RebaseListRow>,
    list: RebaseList
): ReadonlyMap<string, RebaseListRow> {
    return new Map([...known, ...list.rows.map((row): [string, RebaseListRow] => [row.hash, row])])
}

function stayOf(list: RebaseList, openingLines: ListLine[]): RebaseListState['stay'] {
    return { baseHash: list.baseHash, oldestHash: list.rows.at(-1)!.hash, openingLines }
}

function loaded(list: RebaseList, selectHash: string | null | undefined): RebaseListState {
    const isListed = list.rows.some((row) => row.hash === selectHash)
    const arrangement = openedArrangement(list)
    return {
        list,
        ...arrangement,
        placesFixups: list.placesFixups,
        knownRows: withRows(new Map(), list),
        stay: stayOf(list, arrangement.openingLines),
        removedPushed: null,
        commands: [],
        afterEveryCommit: null,
        messages: new Map(),
        squashMessages: new Map(),
        chosenRewords: new Set(),
        chosenPicks: new Set(),
        ...selectionOf(arrangement.lines, isListed ? (selectHash as string) : list.rows[0].hash)
    }
}

/** The rows a picked place added, older than the ones listed before, newest first. */
export function addedRows({ list, stay }: RebaseListState): RebaseListRow[] {
    if (list.onto === null || list.onto.oldestHash !== null) return []
    const oldest = list.rows.findIndex((row) => row.hash === stay.oldestHash)
    return oldest < 0 ? [] : list.rows.slice(oldest + 1)
}

function removedPushedOf(state: RebaseListState, list: RebaseList): RebaseListState['removedPushed'] {
    if (list.onto === null || list.onto.oldestHash === null) return null
    const { pushedHashes, pushedTo } = state.list
    const removed = addedRows(state).findLast((row) => pushedHashes.includes(row.hash))
    if (removed === undefined) return state.removedPushed
    return { commitHash: removed.hash, remote: pushedTo! }
}

// Keeps the picked and shown rows that are still listed.
function keptSelection(
    state: RebaseListState,
    list: RebaseList,
    lines: ListLine[]
): Pick<RebaseListState, 'picked' | 'shownHash'> {
    const listed = new Set(list.rows.map((row) => row.hash))
    if (state.commands.some((command) => command.id === state.shownHash)) {
        return { picked: state.picked, shownHash: state.shownHash }
    }
    const items = [...state.picked.items].filter((hash) => listed.has(hash))
    const shownHash = state.shownHash !== null && listed.has(state.shownHash) ? state.shownHash : null
    if (items.length === 0) return selectionOf(lines, shownHash ?? list.rows[0]?.hash ?? null)
    const anchor = items.includes(state.picked.anchor ?? '') ? state.picked.anchor : items[0]
    return { picked: { items: new Set(items), anchor }, shownHash: shownHash ?? items[0] }
}

function relisted(state: RebaseListState, list: RebaseList): RebaseListState {
    const arrangement = rearranged(state, list, state.stay.openingLines)
    return {
        ...state,
        ...arrangement,
        list,
        placesFixups: list.placesFixups,
        knownRows: withRows(state.knownRows, list),
        stay: list.onto === null ? stayOf(list, arrangement.openingLines) : state.stay,
        removedPushed: removedPushedOf(state, list),
        ...keptSelection(state, list, arrangement.lines)
    }
}

// Keeps every edit and adds the older rows as picks.
function withOlderRows(state: RebaseListState, list: RebaseList): RebaseListState {
    const known = new Set(state.lines.map((line) => line.commitHash))
    const older: ListLine[] = openingLinesOf({ ...list, placesFixups: false }).filter(
        (line) => !known.has(line.commitHash)
    )
    // A row that was listed before comes back with the action chosen for it.
    const chosen = older.map((line) =>
        line.kind === 'commit'
            ? { ...line, action: state.ownActions.get(line.commitHash) ?? line.action }
            : line
    )
    const openingLines = [...older, ...state.openingLines]
    return {
        ...state,
        list,
        placesFixups: list.placesFixups,
        knownRows: withRows(state.knownRows, list),
        stay: stayOf(list, openingLines),
        openingLines,
        lines: [...chosen, ...state.lines]
    }
}

export function rebaseListReducer(
    state: RebaseListState | null,
    action: RebaseListAction
): RebaseListState | null {
    if (action.type === 'loaded') return loaded(action.list, action.selectHash ?? state?.shownHash)
    if (state === null) return state
    switch (action.type) {
        case 'older':
            return action.list.headHash === state.list.headHash ? withOlderRows(state, action.list) : state
        case 'relisted':
            return action.list.branchName === state.list.branchName ? relisted(state, action.list) : state
        case 'add-command':
            return {
                ...state,
                ...editCommands(state, action),
                picked: { items: new Set(), anchor: null },
                shownHash: action.id
            }
        case 'set-command-after-every':
        case 'move-command':
        case 'step-command':
            return { ...state, ...editCommands(state, action) }
        case 'type-command':
            return {
                ...state,
                commands: state.commands.map((command) =>
                    command.id === action.id ? { ...command, command: action.command } : command
                )
            }
        case 'remove-command': {
            const commands = state.commands.filter((command) => command.id !== action.id)
            if (state.shownHash !== action.id) return { ...state, commands }
            // The commit the command ran after, or else the oldest one.
            const afterHash = state.commands.find((command) => command.id === action.id)?.afterHash
            const next = afterHash ?? state.lines[0]?.commitHash
            return { ...state, commands, ...selectionOf(state.lines, next ?? null) }
        }
        default:
            return editList(state, action)
    }
}
