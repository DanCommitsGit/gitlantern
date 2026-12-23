import { squashedMessage, type CommitMessage } from '../../shared/commit-message'
import {
    groupRebaseLines,
    isDrop,
    isFold,
    rebaseLineProblem,
    textAfterFirstLine,
    withoutAutosquashLine,
    type RebaseCommitLine,
    type RebaseLine,
    type RebaseRun
} from '../../shared/rebase-list'
import type { RebaseListState } from './rebase-list-state'

// What the list's state means for the request that runs it and for what the screen says about it.

export function isSameMessage(first: CommitMessage, second: CommitMessage): boolean {
    return first.summary === second.summary && first.description === second.description
}

function originalMessage(state: RebaseListState, commitHash: string): CommitMessage {
    return state.list.rows.find((row) => row.hash === commitHash)!.message
}

/** The message typed for a commit, or else the one it has. */
export function messageOf(state: RebaseListState, commitHash: string): CommitMessage {
    return state.messages.get(commitHash) ?? originalMessage(state, commitHash)
}

// The message typed for a commit, when it differs from the one the commit has.
function changedMessage(state: RebaseListState, commitHash: string): CommitMessage | null {
    const typed = state.messages.get(commitHash)
    return typed === undefined || isSameMessage(typed, originalMessage(state, commitHash)) ? null : typed
}

/** The runs of the list, leaving out any squash or fixup that has no commit to go into. */
export function runsOf(lines: readonly RebaseLine[]): RebaseRun[] {
    const firstKept = lines.findIndex((line) => !isDrop(line) && !isFold(line))
    return groupRebaseLines(firstKept < 0 ? [] : lines.slice(firstKept)).runs
}

/** For each squash and fixup row that has one, the commit the row goes into. */
export function foldTargets(lines: readonly RebaseLine[]): Map<string, string> {
    return new Map(
        runsOf(lines).flatMap((run) =>
            run.folded.map((line): [string, string] => [line.commitHash, run.target.commitHash])
        )
    )
}

// The `amend!` commits the list opened as fixups, whose message replaces their target's while they stay fixups.
function isPlacedAmend(state: RebaseListState, line: RebaseCommitLine): boolean {
    return (
        line.action === 'fixup' &&
        originalMessage(state, line.commitHash).summary.startsWith('amend! ') &&
        state.openingLines.some(
            (opening) =>
                opening.kind === 'commit' &&
                opening.commitHash === line.commitHash &&
                opening.action === 'fixup'
        )
    )
}

/** Git's message for a run, or null when its commit keeps the one it has. */
function defaultRunMessage(state: RebaseListState, { target, folded }: RebaseRun): CommitMessage | null {
    let message = messageOf(state, target.commitHash)
    let isChanged = changedMessage(state, target.commitHash) !== null
    for (const line of folded) {
        if (isPlacedAmend(state, line)) message = textAfterFirstLine(messageOf(state, line.commitHash))
        else if (line.action === 'squash') {
            message = squashedMessage(message, withoutAutosquashLine(messageOf(state, line.commitHash)))
        } else continue
        isChanged = true
    }
    return isChanged ? message : null
}

/** The message of the commit a run becomes. */
export function runMessage(state: RebaseListState, run: RebaseRun): CommitMessage {
    const { commitHash, kind } = run.target
    const typed = kind === 'merge' ? undefined : state.squashMessages.get(commitHash)
    return typed ?? defaultRunMessage(state, run) ?? messageOf(state, commitHash)
}

/** For each commit that rows go into, the message it will have. */
export function foldedMessages(state: RebaseListState): Map<string, CommitMessage> {
    return new Map(
        runsOf(state.lines)
            .filter((run) => run.folded.length > 0)
            .map((run) => [run.target.commitHash, runMessage(state, run)])
    )
}

/** The lines to run, oldest first. */
export function requestLines(state: RebaseListState): RebaseLine[] {
    const runs = new Map(runsOf(state.lines).map((run) => [run.target.commitHash, run]))
    return state.lines.map((line): RebaseLine => {
        if (line.kind === 'merge') return line
        const run = runs.get(line.commitHash)
        if (run !== undefined && run.folded.length > 0) {
            const message = state.squashMessages.get(line.commitHash) ?? defaultRunMessage(state, run)
            if (line.action === 'edit') return { ...line, message }
            return { ...line, action: message === null ? 'pick' : 'reword', message }
        }
        if (line.action !== 'pick' && line.action !== 'reword') return { ...line, message: null }
        const message = changedMessage(state, line.commitHash)
        return { ...line, action: message === null ? 'pick' : 'reword', message }
    })
}

export type ListProblem =
    | { kind: 'unchanged' }
    | { kind: 'nothing-to-fold-into'; commitHash: string }
    | { kind: 'no-commits' }
    | { kind: 'no-summary'; commitHash: string }

// The index of the first line that differs from the history as it is, or -1.
function firstChange(state: RebaseListState, lines: readonly RebaseLine[]): number {
    const { rows } = state.list
    return lines.findIndex(
        (line, index) =>
            line.commitHash !== rows[rows.length - 1 - index].hash ||
            (line.kind === 'commit' && (line.action !== 'pick' || line.message !== null))
    )
}

/** Why the list can't start, or null when it can. */
export function listProblem(state: RebaseListState, lines = requestLines(state)): ListProblem | null {
    if (firstChange(state, lines) < 0) return { kind: 'unchanged' }
    const problem = rebaseLineProblem(state.lines, state.list.baseHash)
    if (problem === 'no-commits') return { kind: problem }
    if (problem === 'nothing-to-fold-into') {
        return { kind: problem, commitHash: state.lines.find(isFold)!.commitHash }
    }
    const unsummarized = lines.find((line) => line.kind === 'commit' && line.message?.summary.trim() === '')
    return unsummarized === undefined ? null : { kind: 'no-summary', commitHash: unsummarized.commitHash }
}

/** Whether someone has changed the list since it opened. */
export function isEdited(state: RebaseListState): boolean {
    const hasChangedMessage = [...state.messages.keys()].some((hash) => changedMessage(state, hash) !== null)
    return (
        hasChangedMessage ||
        state.squashMessages.size > 0 ||
        state.lines.length !== state.openingLines.length ||
        state.lines.some((line, index) => {
            const opening = state.openingLines[index]
            return (
                line.commitHash !== opening.commitHash ||
                (line.kind === 'commit' && opening.kind === 'commit' && line.action !== opening.action)
            )
        })
    )
}

export interface RebaseEffects {
    // The oldest commit that gets a new hash, or null when none does.
    oldestChangedHash: string | null
    // How many rows get new hashes.
    changedCount: number
    isPushedChanged: boolean
    // The other branches that can move to the new commits.
    movableBranches: string[]
    // The branches and tags that stay on old commits.
    keptBy: string[]
}

/** What running `lines` would touch. */
export function effectsOf(state: RebaseListState, lines: readonly RebaseLine[]): RebaseEffects {
    const { list } = state
    let index = firstChange(state, lines)
    if (index < 0) {
        return {
            oldestChangedHash: null,
            changedCount: 0,
            isPushedChanged: false,
            movableBranches: [],
            keptBy: []
        }
    }
    // A squash or fixup also rewrites the commit it goes into, even across dropped rows.
    const keptIndex = lines.findIndex((line, lineIndex) => lineIndex >= index && !isDrop(line))
    if (keptIndex >= 0 && isFold(lines[keptIndex])) {
        index = keptIndex
        while (index > 0 && (isFold(lines[index]) || isDrop(lines[index]))) index--
    }
    const oldestFirst = [...list.rows].reverse()
    const changedRows = oldestFirst.slice(index)
    const changedHashes = changedRows.map((row) => row.hash)
    const dropped = new Set(lines.filter(isDrop).map((line) => line.commitHash))
    const rowHashes = new Set(list.rows.map((row) => row.hash))
    // A rewritten merge can also rewrite commits of the merged branch, which aren't rows.
    const mergedHashes = changedRows.some((row) => row.isMerge)
        ? Object.keys(list.movableBranches).filter((hash) => !rowHashes.has(hash))
        : []
    const movableBranches = [...changedHashes, ...mergedHashes]
        .filter((hash) => !dropped.has(hash))
        .flatMap((hash) => list.movableBranches[hash] ?? [])
    const movable = new Set(movableBranches)
    const keptBy = new Set(changedHashes.flatMap((hash) => list.keptBy[hash] ?? []))
    return {
        oldestChangedHash: changedHashes[0],
        changedCount: changedHashes.length,
        isPushedChanged: list.pushedHashes.includes(changedHashes[0]),
        movableBranches,
        keptBy: [...keptBy].filter((name) => !movable.has(name))
    }
}
