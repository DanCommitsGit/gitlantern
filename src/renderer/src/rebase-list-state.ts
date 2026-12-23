import type { CommitMessage } from '../../shared/commit-message'
import type { RebaseAction, RebaseList, RebaseListRow } from '../../shared/rebase-list'
import { pickListItem, type ListPick, type PickModifiers } from './list-picking'
import {
    openedArrangement,
    openingLinesOf,
    rearranged,
    type Arrangement,
    type ListLine
} from './rebase-list-lines'
import { moveLinesToGap, stepLines } from './rebase-list-moves'
import { isSameMessage } from './rebase-list-request'

// The lines' messages are always null; the messages typed are held in `messages` and `squashMessages`.
export interface RebaseListState extends Arrangement {
    list: RebaseList
    // Every row listed so far, by hash. A row can go away and come back.
    knownRows: ReadonlyMap<string, RebaseListRow>
    // The list with no place picked to rebase onto: the commit below its oldest row, that row and the opening lines.
    stay: { baseHash: string | null; oldestHash: string; openingLines: ListLine[] }
    // The oldest pushed commit among those left off a list rebased onto another place, and where it was pushed.
    removedPushed: { commitHash: string; remote: string } | null
    // The message typed for a commit, by its hash.
    messages: ReadonlyMap<string, CommitMessage>
    // The message typed for the commit a squash or fixup goes into, by that commit's hash.
    squashMessages: ReadonlyMap<string, CommitMessage>
    // The commits set to Reword from the menu or by key, which stay Reword with their original message.
    chosenRewords: ReadonlySet<string>
    // Commits someone set to Pick, so that Pick is still their chosen action after a typed message is typed back.
    chosenPicks: ReadonlySet<string>
    picked: ListPick
    // The last row clicked, whose details show. null when no commit is listed.
    shownHash: string | null
}

export type RebaseListAction =
    // A list just read. `selectHash` is the row to select, when the list has it.
    | { type: 'loaded'; list: RebaseList; selectHash?: string }
    // The same list read with more rows at its old end.
    | { type: 'older'; list: RebaseList }
    // The same branch read again, onto another place or with other commits, keeping what was changed.
    | { type: 'relisted'; list: RebaseList }
    | { type: 'click'; commitHash: string; modifiers: PickModifiers; shownOrder: string[] }
    | { type: 'set-action'; commitHashes: string[]; action: RebaseAction }
    | { type: 'type-message'; commitHash: string; message: CommitMessage }
    | { type: 'type-squash-message'; commitHash: string; message: CommitMessage }
    // `step` and `gap` count in the list's own order, oldest first.
    | { type: 'step'; step: 1 | -1 }
    | { type: 'move'; commitHashes: string[]; gap: number }

export function rowOf(list: RebaseList, commitHash: string): RebaseListRow {
    return list.rows.find((row) => row.hash === commitHash) as RebaseListRow
}

function mergeHashes(list: RebaseList): Set<string> {
    return new Set(list.rows.filter((row) => row.isMerge).map((row) => row.hash))
}

function selectionOf(
    list: RebaseList,
    commitHash: string | null
): Pick<RebaseListState, 'picked' | 'shownHash'> {
    const items = commitHash === null || mergeHashes(list).has(commitHash) ? [] : [commitHash]
    return { picked: { items: new Set(items), anchor: items[0] ?? null }, shownHash: commitHash }
}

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
        knownRows: withRows(new Map(), list),
        stay: stayOf(list, arrangement.openingLines),
        removedPushed: null,
        messages: new Map(),
        squashMessages: new Map(),
        chosenRewords: new Set(),
        chosenPicks: new Set(),
        ...selectionOf(list, isListed ? (selectHash as string) : list.rows[0].hash)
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
    list: RebaseList
): Pick<RebaseListState, 'picked' | 'shownHash'> {
    const listed = new Set(list.rows.map((row) => row.hash))
    const items = [...state.picked.items].filter((hash) => listed.has(hash))
    const shownHash = state.shownHash !== null && listed.has(state.shownHash) ? state.shownHash : null
    if (items.length === 0) return selectionOf(list, shownHash ?? list.rows[0]?.hash ?? null)
    const anchor = items.includes(state.picked.anchor ?? '') ? state.picked.anchor : items[0]
    return { picked: { items: new Set(items), anchor }, shownHash: shownHash ?? items[0] }
}

function relisted(state: RebaseListState, list: RebaseList): RebaseListState {
    const arrangement = rearranged(state, list, state.stay.openingLines)
    return {
        ...state,
        ...arrangement,
        list,
        knownRows: withRows(state.knownRows, list),
        stay: list.onto === null ? stayOf(list, arrangement.openingLines) : state.stay,
        removedPushed: removedPushedOf(state, list),
        ...keptSelection(state, list)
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
        knownRows: withRows(state.knownRows, list),
        stay: stayOf(list, openingLines),
        openingLines,
        lines: [...chosen, ...state.lines]
    }
}

function setAction(state: RebaseListState, commitHashes: string[], action: RebaseAction): RebaseListState {
    const changed = new Set(commitHashes)
    const messages = new Map(state.messages)
    const chosenRewords = new Set(state.chosenRewords)
    const chosenPicks = new Set(state.chosenPicks)
    const ownActions = new Map(state.ownActions)
    const lines = state.lines.map((line) => {
        if (line.kind !== 'commit' || !changed.has(line.commitHash)) return line
        if (action === 'reword') chosenRewords.add(line.commitHash)
        else chosenRewords.delete(line.commitHash)
        if (action === 'pick') {
            // Pick keeps the commit as it is, so a message typed for it is let go.
            messages.delete(line.commitHash)
            chosenPicks.add(line.commitHash)
        } else chosenPicks.delete(line.commitHash)
        ownActions.set(line.commitHash, action)
        return { ...line, action }
    })
    return { ...state, lines, messages, chosenRewords, chosenPicks, ownActions }
}

function typeMessage(state: RebaseListState, commitHash: string, message: CommitMessage): RebaseListState {
    const isOriginal = isSameMessage(message, rowOf(state.list, commitHash).message)
    const ownActions = new Map(state.ownActions)
    const lines = state.lines.map((line) => {
        if (line.kind !== 'commit' || line.commitHash !== commitHash) return line
        if (line.action === 'pick' && !isOriginal) {
            ownActions.set(commitHash, 'reword')
            return { ...line, action: 'reword' as const }
        }
        if (line.action === 'reword' && isOriginal && !state.chosenRewords.has(commitHash)) {
            if (state.chosenPicks.has(commitHash)) ownActions.set(commitHash, 'pick')
            else ownActions.delete(commitHash)
            return { ...line, action: 'pick' as const }
        }
        return line
    })
    return { ...state, lines, ownActions, messages: new Map(state.messages).set(commitHash, message) }
}

function click(
    state: RebaseListState,
    { commitHash, modifiers, shownOrder }: Extract<RebaseListAction, { type: 'click' }>
): RebaseListState {
    const merges = mergeHashes(state.list)
    if (merges.has(commitHash)) return { ...state, ...selectionOf(state.list, commitHash) }
    const orderedCommits = shownOrder.filter((hash) => !merges.has(hash))
    const { items, anchor, shownItem } = pickListItem(orderedCommits, state.picked, commitHash, modifiers)
    return { ...state, picked: { items, anchor }, shownHash: shownItem }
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
        case 'click':
            return click(state, action)
        case 'set-action':
            return setAction(state, action.commitHashes, action.action)
        case 'type-message':
            return typeMessage(state, action.commitHash, action.message)
        case 'type-squash-message':
            return {
                ...state,
                squashMessages: new Map(state.squashMessages).set(action.commitHash, action.message)
            }
        case 'step':
            return { ...state, lines: stepLines(state.lines, state.picked.items, action.step) }
        case 'move':
            return { ...state, lines: moveLinesToGap(state.lines, new Set(action.commitHashes), action.gap) }
    }
}
