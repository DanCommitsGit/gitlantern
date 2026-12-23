import type { CommitMessage } from '../../shared/commit-message'
import {
    placeFixups,
    type RebaseAction,
    type RebaseLine,
    type RebaseList,
    type RebaseListRow
} from '../../shared/rebase-list'
import { pickListItem, type ListPick, type PickModifiers } from './list-picking'
import { moveLinesToGap, stepLines } from './rebase-list-moves'
import { isSameMessage } from './rebase-list-request'

export interface RebaseListState {
    list: RebaseList
    // The list as it opened, and as it is now, oldest first. Their messages are always null; the messages typed are
    // held in `messages` and `squashMessages`.
    openingLines: RebaseLine[]
    lines: RebaseLine[]
    // The message typed for a commit, by its hash.
    messages: ReadonlyMap<string, CommitMessage>
    // The message typed for the commit a squash or fixup goes into, by that commit's hash.
    squashMessages: ReadonlyMap<string, CommitMessage>
    // The commits set to Reword from the menu or by key, which stay Reword with their original message.
    chosenRewords: ReadonlySet<string>
    picked: ListPick
    // The last row clicked, whose details show.
    shownHash: string
}

export type RebaseListAction =
    // A list just read. `selectHash` is the row to select, when the list has it.
    | { type: 'loaded'; list: RebaseList; selectHash?: string }
    // The same list read with more rows at its old end.
    | { type: 'older'; list: RebaseList }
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

function openingLinesOf(list: RebaseList): RebaseLine[] {
    const rows = [...list.rows].reverse()
    if (!list.placesFixups) {
        return rows.map((row) =>
            row.isMerge
                ? { kind: 'merge', commitHash: row.hash }
                : { kind: 'commit', action: 'pick', commitHash: row.hash, message: null }
        )
    }
    return placeFixups(rows).map((line) => (line.kind === 'merge' ? line : { ...line, message: null }))
}

function mergeHashes(list: RebaseList): Set<string> {
    return new Set(list.rows.filter((row) => row.isMerge).map((row) => row.hash))
}

function selectionOf(list: RebaseList, commitHash: string): Pick<RebaseListState, 'picked' | 'shownHash'> {
    const items = mergeHashes(list).has(commitHash) ? [] : [commitHash]
    return { picked: { items: new Set(items), anchor: items[0] ?? null }, shownHash: commitHash }
}

function loaded(list: RebaseList, selectHash: string | undefined): RebaseListState {
    const openingLines = openingLinesOf(list)
    const isListed = list.rows.some((row) => row.hash === selectHash)
    return {
        list,
        openingLines,
        lines: openingLines,
        messages: new Map(),
        squashMessages: new Map(),
        chosenRewords: new Set(),
        ...selectionOf(list, isListed ? (selectHash as string) : list.rows[0].hash)
    }
}

// Keeps every edit and adds the older rows as picks.
function withOlderRows(state: RebaseListState, list: RebaseList): RebaseListState {
    const known = new Set(state.lines.map((line) => line.commitHash))
    const older: RebaseLine[] = openingLinesOf({ ...list, placesFixups: false }).filter(
        (line) => !known.has(line.commitHash)
    )
    return {
        ...state,
        list,
        openingLines: [...older, ...state.openingLines],
        lines: [...older, ...state.lines]
    }
}

function setAction(state: RebaseListState, commitHashes: string[], action: RebaseAction): RebaseListState {
    const changed = new Set(commitHashes)
    const messages = new Map(state.messages)
    const chosenRewords = new Set(state.chosenRewords)
    const lines = state.lines.map((line) => {
        if (line.kind === 'merge' || !changed.has(line.commitHash)) return line
        if (action === 'reword') chosenRewords.add(line.commitHash)
        else chosenRewords.delete(line.commitHash)
        // Pick keeps the commit as it is, so a message typed for it is let go.
        if (action === 'pick') messages.delete(line.commitHash)
        return { ...line, action }
    })
    return { ...state, lines, messages, chosenRewords }
}

function typeMessage(state: RebaseListState, commitHash: string, message: CommitMessage): RebaseListState {
    const isOriginal = isSameMessage(message, rowOf(state.list, commitHash).message)
    const lines = state.lines.map((line) => {
        if (line.kind === 'merge' || line.commitHash !== commitHash) return line
        if (line.action === 'pick' && !isOriginal) return { ...line, action: 'reword' as const }
        if (line.action === 'reword' && isOriginal && !state.chosenRewords.has(commitHash)) {
            return { ...line, action: 'pick' as const }
        }
        return line
    })
    return { ...state, lines, messages: new Map(state.messages).set(commitHash, message) }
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
