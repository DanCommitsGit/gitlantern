import type { CommitMessage } from '../../shared/commit-message'
import { commandProblem } from '../../shared/rebase-command'
import { isFold, type RebaseAction, type RebaseRun } from '../../shared/rebase-list'
import type { RemainingCommits, RemainingCommitsRequest, RemainingLine } from '../../shared/remaining-commits'
import type { Operation } from '../../shared/repository-types'
import { hasUncommittedMessage } from './can-continue'
import { editList, selectionOf, type ListEditAction, type ListEditState } from './list-edit-state'
import { appliedLines, type ListLine } from './rebase-list-lines'
import {
    changedMessage,
    defaultRunMessage,
    foldTargets,
    runsOf,
    type ListProblem
} from './rebase-list-request'

// The list of commits a stopped rebase hasn't reached: how it opens, what saving it sends and what stops that.

// The list as read from git, and as it is on screen.
export interface RemainingList {
    read: RemainingCommits
    list: ListEditState
}

function linesOf(read: RemainingCommits): ListLine[] {
    const stopped: ListLine = { kind: 'stopped', commitHash: read.stoppedAt.hash, stretch: -1 }
    const listed = read.stretches.flatMap(({ lines, canFoldFirst }, stretch) =>
        lines.map((line): ListLine => {
            const place = canFoldFirst ? { stretch } : { stretch, noEarlierCommit: true as const }
            if (line.kind === 'command') {
                const { id, text, command } = line
                const shown = command === undefined ? { text } : { text: command, command }
                return { kind: 'command', commitHash: id, ...shown, ...place }
            }
            if (line.kind === 'merge') return { kind: 'merge', commitHash: line.commitHash, ...place }
            const { action, commitHash } = line
            return { kind: 'commit', action, commitHash, message: null, ...place }
        })
    )
    return [stopped, ...listed]
}

// `selectHash` is the row to select, when the list has it; otherwise the newest commit is.
export function openedRemaining(read: RemainingCommits, selectHash?: string | null): ListEditState {
    const lines = linesOf(read)
    const rows = [...read.rows, read.stoppedAt]
    const messages = new Map<string, CommitMessage>()
    const squashMessages = new Map<string, CommitMessage>()
    const foldedInto = new Set(
        runsOf(lines)
            .filter((run) => run.folded.length > 0)
            .map((run) => run.target.commitHash)
    )
    for (const line of read.stretches.flatMap((stretch) => stretch.lines)) {
        if (line.kind !== 'commit' || line.message === null) continue
        const held = foldedInto.has(line.commitHash) ? squashMessages : messages
        held.set(line.commitHash, line.message)
    }
    if (read.stoppedMessage !== null) squashMessages.set(read.stoppedAt.hash, read.stoppedMessage)
    const isListed = rows.some((row) => row.hash === selectHash)
    return {
        knownRows: new Map(rows.map((row) => [row.hash, row])),
        openingLines: lines,
        lines,
        placesFixups: false,
        ownActions: new Map(),
        messages,
        squashMessages,
        chosenRewords: new Set(
            lines.flatMap((line) =>
                line.kind === 'commit' && line.action === 'reword' ? [line.commitHash] : []
            )
        ),
        chosenPicks: new Set(),
        ...selectionOf(lines, isListed ? (selectHash as string) : rows[0].hash)
    }
}

// The message a commit that rows go into gets, or null for git's default.
function foldMessage(state: ListEditState, run: RebaseRun): CommitMessage | null {
    const typed = state.squashMessages.get(run.target.commitHash)
    if (typed !== undefined) return typed
    const hasTypedPart = [run.target, ...run.folded.filter((line) => line.action === 'squash')].some(
        (line) => changedMessage(state, line.commitHash) !== null
    )
    return hasTypedPart ? defaultRunMessage(state, run) : null
}

export function remainingRequest(read: RemainingCommits, state: ListEditState): RemainingCommitsRequest {
    // Each command line's text as git's list has it, which the row may not show.
    const commandTexts = new Map(
        read.stretches.flatMap(({ lines }) =>
            lines.flatMap((line): [string, string][] =>
                line.kind === 'command' ? [[line.id, line.text]] : []
            )
        )
    )

    const runs = new Map(
        runsOf(state.lines)
            .filter((run) => run.folded.length > 0)
            .map((run) => [run.target.commitHash, run])
    )
    const openedRewords = new Set(
        state.openingLines.flatMap((line) =>
            line.kind === 'commit' && line.action === 'reword' ? [line.commitHash] : []
        )
    )

    function commitLine(commitHash: string, action: RebaseAction): RemainingLine {
        const run = runs.get(commitHash)
        if (run === undefined && (action === 'squash' || action === 'fixup' || action === 'drop')) {
            return { kind: 'commit', action, commitHash, message: null }
        }
        const message = run === undefined ? changedMessage(state, commitHash) : foldMessage(state, run)
        if (action === 'edit') return { kind: 'commit', action, commitHash, message }
        // A reword line of git's own list, with no message typed, stays one.
        const staysReword = action === 'reword' && openedRewords.has(commitHash)
        const kept = message !== null || staysReword ? 'reword' : 'pick'
        return { kind: 'commit', action: kept, commitHash, message }
    }

    const stoppedRun = runs.get(read.stoppedAt.hash)
    return {
        listId: read.listId,
        stoppedMessage: stoppedRun === undefined ? null : foldMessage(state, stoppedRun),
        stretches: read.stretches.map((_, stretch) =>
            state.lines
                .filter((line) => line.stretch === stretch)
                .map((line): RemainingLine => {
                    if (line.kind === 'command') {
                        const { commitHash: id, command } = line
                        const changed = command === undefined ? {} : { command }
                        return { kind: 'command', id, text: commandTexts.get(id)!, ...changed }
                    }
                    if (line.kind === 'commit') return commitLine(line.commitHash, line.action)
                    return { kind: 'merge', commitHash: line.commitHash }
                })
        )
    }
}

/** The commit form's message as edited for the commit git stopped at. */
export interface FormMessage {
    message: CommitMessage
    // At a pause the form's text started from HEAD's message, without anything still to be squashed into HEAD.
    isAtPause: boolean
}

/**
 * The commit form's message when it was edited from the message of the commit git stopped at, otherwise null. At a
 * pause the form holds that commit's message only while Amend is ticked.
 */
export function editedStoppedMessage(
    operation: Operation | null | undefined,
    isAmending: boolean,
    form: CommitMessage
): FormMessage | null {
    if (operation?.kind !== 'rebase' || form.summary.trim() === '') return null
    if (operation.pause !== undefined && !isAmending) return null
    return hasUncommittedMessage(form, operation.pause?.headMessage ?? operation.message)
        ? { message: form, isAtPause: operation.pause !== undefined }
        : null
}

/**
 * The list with the edited message of the commit form as the stopped commit's, unless one was typed in the list. When
 * the form's text already holds the commits squashed into that commit, it is the message after the squash.
 */
export function withFormMessage(remaining: RemainingList, form: FormMessage | null): RemainingList {
    if (form === null) return remaining
    const { read, list } = remaining
    const stoppedHash = read.stoppedAt.hash
    const isSquashedInto = runsOf(list.openingLines).some(
        (run) => run.target.commitHash === stoppedHash && run.folded.length > 0
    )
    if (!isSquashedInto || (form.isAtPause && read.stoppedMessage === null)) {
        const messages = new Map(list.messages).set(stoppedHash, form.message)
        return { read, list: { ...list, messages } }
    }
    const isTypedInList = list.squashMessages.get(stoppedHash) !== (read.stoppedMessage ?? undefined)
    if (isTypedInList) return remaining
    const squashMessages = new Map(list.squashMessages).set(stoppedHash, form.message)
    return { read, list: { ...list, squashMessages } }
}

// The form's message alone is no change to the list.
export function isRemainingChanged(remaining: RemainingList, form: FormMessage | null = null): boolean {
    const { read } = remaining
    const opened = withFormMessage({ read, list: openedRemaining(read) }, form)
    const current = withFormMessage(remaining, form)
    return (
        JSON.stringify(remainingRequest(read, current.list)) !==
        JSON.stringify(remainingRequest(read, opened.list))
    )
}

/** Why the list can't be saved, or null when it can. */
export function remainingProblem(
    remaining: RemainingList,
    form: FormMessage | null = null
): ListProblem | null {
    if (!isRemainingChanged(remaining, form)) return { kind: 'unchanged' }
    const { read, list } = withFormMessage(remaining, form)
    const targets = foldTargets(list.lines)
    const stranded = appliedLines(list.lines).find((line) => isFold(line) && !targets.has(line.commitHash))
    if (stranded !== undefined) return { kind: 'nothing-to-fold-into', commitHash: stranded.commitHash }
    const hasEmptyCommand = list.lines.some(
        (line) =>
            line.kind === 'command' && line.command !== undefined && commandProblem(line.command) !== null
    )
    if (hasEmptyCommand) return { kind: 'empty-command' }
    const request = remainingRequest(read, list)
    if (request.stoppedMessage?.summary.trim() === '') {
        return { kind: 'no-summary', commitHash: read.stoppedAt.hash }
    }
    const unsummarized = request.stretches
        .flat()
        .find((line) => line.kind === 'commit' && line.message?.summary.trim() === '')
    return unsummarized?.kind === 'commit'
        ? { kind: 'no-summary', commitHash: unsummarized.commitHash }
        : null
}

export type RemainingAction =
    // The list just read from git. A list the person changed, or that git's still matches, stays as it is.
    { type: 'read'; read: RemainingCommits } | ListEditAction

export function remainingReducer(
    remaining: RemainingList | null,
    action: RemainingAction
): RemainingList | null {
    if (action.type !== 'read') {
        return remaining && { ...remaining, list: editList(remaining.list, action) }
    }
    const { read } = action
    if (remaining !== null) {
        const isSameList =
            remaining.read.listId === read.listId &&
            remaining.read.stoppedAt.hash === read.stoppedAt.hash &&
            remaining.read.branchName === read.branchName
        if (isSameList || isRemainingChanged(remaining)) return remaining
    }
    return { read, list: openedRemaining(read, remaining?.list.shownHash) }
}
