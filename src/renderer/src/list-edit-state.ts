import type { CommitMessage } from '../../shared/commit-message'
import type { RebaseAction, RebaseListRow } from '../../shared/rebase-list'
import { pickListItem, type ListPick, type PickModifiers } from './list-picking'
import type { ListLine } from './rebase-list-lines'
import { moveLinesToGap, stepLines } from './rebase-list-moves'
import { isSameMessage } from './rebase-list-request'

// What can be done to the rows of a list of commits to rebase, started or not.

export interface ListEditState {
    // Every row listed so far, by hash. A row can go away and come back.
    knownRows: ReadonlyMap<string, RebaseListRow>
    // The lines as the list opened. Their messages, and those of `lines`, are always null; the messages are held in
    // `messages` and `squashMessages`.
    openingLines: ListLine[]
    // Oldest first.
    lines: ListLine[]
    // Whether fixups opened next to their targets, where an `amend!` commit's message replaces its target's.
    placesFixups: boolean
    // The actions someone chose, by commit hash.
    ownActions: ReadonlyMap<string, RebaseAction>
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

export type ListEditAction =
    | { type: 'click'; commitHash: string; modifiers: PickModifiers; shownOrder: string[] }
    | { type: 'set-action'; commitHashes: string[]; action: RebaseAction }
    | { type: 'type-message'; commitHash: string; message: CommitMessage }
    | { type: 'type-squash-message'; commitHash: string; message: CommitMessage }
    // For a row of the list that is a command.
    | { type: 'type-command'; id: string; command: string }
    | { type: 'remove-command'; id: string }
    // `step` and `gap` count in the list's own order, oldest first.
    | { type: 'step'; step: 1 | -1 }
    | { type: 'move'; commitHashes: string[]; gap: number }

// The rows that are shown but can't be picked, moved or changed.
function fixedHashes(lines: readonly ListLine[]): Set<string> {
    return new Set(lines.filter((line) => line.kind !== 'commit').map((line) => line.commitHash))
}

/** The selection with only `commitHash` shown, and picked too when it is a commit that can be changed. */
export function selectionOf(
    lines: readonly ListLine[],
    commitHash: string | null
): Pick<ListEditState, 'picked' | 'shownHash'> {
    const items = commitHash === null || fixedHashes(lines).has(commitHash) ? [] : [commitHash]
    return { picked: { items: new Set(items), anchor: items[0] ?? null }, shownHash: commitHash }
}

function setAction<State extends ListEditState>(
    state: State,
    commitHashes: string[],
    action: RebaseAction
): State {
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

function typeMessage<State extends ListEditState>(
    state: State,
    commitHash: string,
    message: CommitMessage
): State {
    const isOriginal = isSameMessage(message, state.knownRows.get(commitHash)!.message)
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

function click<State extends ListEditState>(
    state: State,
    { commitHash, modifiers, shownOrder }: Extract<ListEditAction, { type: 'click' }>
): State {
    const fixed = fixedHashes(state.lines)
    // A command is shown without being picked. A line of git's list such as `break` has nothing to show.
    if (!state.knownRows.has(commitHash)) {
        const line = state.lines.find((candidate) => candidate.commitHash === commitHash)
        if (line?.kind === 'command' && line.command === undefined) return state
        return { ...state, picked: { items: new Set(), anchor: null }, shownHash: commitHash }
    }
    if (fixed.has(commitHash)) return { ...state, ...selectionOf(state.lines, commitHash) }
    const orderedCommits = shownOrder.filter((hash) => state.knownRows.has(hash) && !fixed.has(hash))
    const { items, anchor, shownItem } = pickListItem(orderedCommits, state.picked, commitHash, modifiers)
    return { ...state, picked: { items, anchor }, shownHash: shownItem }
}

export function editList<State extends ListEditState>(state: State, action: ListEditAction): State {
    switch (action.type) {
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
        case 'type-command': {
            const { id, command } = action
            const lines = state.lines.map((line) =>
                line.kind === 'command' && line.commitHash === id ? { ...line, command, text: command } : line
            )
            return { ...state, lines }
        }
        case 'remove-command': {
            const lines = state.lines.filter((line) => line.commitHash !== action.id)
            if (state.shownHash !== action.id) return { ...state, lines }
            const next = lines.find((line) => state.knownRows.has(line.commitHash))
            return { ...state, lines, ...selectionOf(lines, next?.commitHash ?? null) }
        }
        case 'step':
            return { ...state, lines: stepLines(state.lines, state.picked.items, action.step) }
        case 'move':
            return { ...state, lines: moveLinesToGap(state.lines, new Set(action.commitHashes), action.gap) }
    }
}
