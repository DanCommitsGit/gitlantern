import type { CommitReplay } from '../../shared/git-actions'
import type { Operation, OperationKind, Pause } from '../../shared/repository-types'
import { shortHashOf } from '../../shared/short-hash'
import { commandStopTitle, leftChangesText, runningDetails } from './command-stop-text'

const OPERATION_VERBS: Record<OperationKind, string> = {
    merge: 'merging',
    rebase: 'rebasing',
    'cherry-pick': 'cherry-picking',
    revert: 'reverting'
}

/** Names a cherry-pick or revert of one commit, such as "Cherry-pick of a1b2c3d". */
export function replayTitle(replay: CommitReplay, commitHash: string): string {
    return `${replay === 'cherry-pick' ? 'Cherry-pick' : 'Revert'} of ${shortHashOf(commitHash)}`
}

function titleOf(operation: Operation): string {
    switch (operation.kind) {
        case 'merge':
            return `Merging ${operation.theirsName} into ${operation.oursName}`
        case 'rebase':
            if (operation.inPlace !== undefined) {
                const { branchName } = operation.inPlace
                return branchName === null ? 'Interactive rebase' : `Interactive rebase of ${branchName}`
            }
            return `Rebasing ${operation.theirsName} onto ${operation.oursName}`
        case 'cherry-pick':
            return `Cherry-picking onto ${operation.oursName}`
        case 'revert':
            return `Reverting on ${operation.oursName}`
    }
}

function fileCountText(count: number): string {
    return `${count} ${count === 1 ? 'file' : 'files'}`
}

function pauseDetails(operation: Operation, pause: Pause, changedCount: number): string[] {
    if (pause.why === 'command') {
        const title = commandStopTitle(pause, changedCount, true)
        const asks =
            pause.outcome === 'left-changes' && changedCount > 0 ? [leftChangesText(changedCount)] : []
        return [title, ...asks, ...commitsLeftDetails(operation)]
    }
    const reason = pauseText(operation, pause)
    return [...(reason === null ? [] : [reason]), ...commitsLeftDetails(operation)]
}

function commitsLeftDetails({ commitsLeft }: Operation): string[] {
    if (commitsLeft === undefined || commitsLeft === 0) return []
    return [`${commitsLeft} ${commitsLeft === 1 ? 'commit' : 'commits'} left`]
}

// Null when git's files don't name the commit being edited, as while git is still writing them.
function pauseText({ stoppedAt }: Operation, pause: Exclude<Pause, { why: 'command' }>): string | null {
    switch (pause.why) {
        case 'edit':
            return stoppedAt === null ? null : `editing ${stoppedAt.shortHash} ${stoppedAt.summary}`
        case 'before-commit':
            return `stopped before ${pause.commit.shortHash} ${pause.commit.summary}`
        case 'after-commit':
            return `stopped after ${pause.commit.shortHash} ${pause.commit.summary}`
    }
}

/** The banner's title and the details after it, such as "stopped at a1b2c3d Add login form" and "1 file left". */
export function operationBannerText(
    operation: Operation | null,
    conflictCount: number,
    // How many files have changes to commit or restore.
    changedCount = 0
): { title: string; details: string[] } | null {
    if (operation === null) {
        return conflictCount === 0
            ? null
            : { title: `Conflicts in ${fileCountText(conflictCount)}`, details: [] }
    }
    const { stoppedAt, pause, running } = operation
    if (running !== undefined) return { title: titleOf(operation), details: runningDetails(operation) }
    if (pause !== undefined) {
        return { title: titleOf(operation), details: pauseDetails(operation, pause, changedCount) }
    }
    return {
        title: titleOf(operation),
        details: [
            ...(stoppedAt === null ? [] : [`stopped at ${stoppedAt.shortHash} ${stoppedAt.summary}`]),
            conflictCount === 0 ? 'No conflicts left' : `${fileCountText(conflictCount)} left`,
            ...commitsLeftDetails(operation)
        ]
    }
}

/** "Keep merging", the button that closes the Abort or Skip question. */
export function keepGoingLabel(kind: OperationKind): string {
    return `Keep ${OPERATION_VERBS[kind]}`
}

/** What stashing does to the operation git stopped in, when no file has a conflict. */
export function stashLossText(kind: OperationKind): { title: string; body: string } {
    if (kind === 'rebase') {
        return {
            title: 'Stash during a rebase?',
            body: 'Your changes go into the stash. Continuing the rebase would then skip the commit git stopped at.'
        }
    }
    return {
        title: `Stash and end the ${kind}?`,
        body: `Your changes go into the stash, and the ${kind} ends without a commit.`
    }
}

/** What aborting throws away. Without earlier work, the count of changed files is unknown (null) or more than 0. */
export function abortLossText(operation: Operation): string {
    if (operation.hasEarlierWork) {
        return `What you changed since the ${operation.kind} started will be lost, commits included.`
    }
    const count = operation.changedSinceStopCount
    const before = `before the ${operation.kind}`
    if (count === null) return `Files you changed since git stopped go back to how they were ${before}.`
    if (count === 1) return `The file you changed since git stopped goes back to how it was ${before}.`
    return `The ${count} files you changed since git stopped go back to how they were ${before}.`
}

/** The words for skipping at a stop. At a merge's edits only the edits are left out, and the new merge stays. */
export function skipText(
    shortHash: string,
    { isAtMergeEdits, mergedName }: Pick<Operation, 'isAtMergeEdits' | 'mergedName'>
): { label: string; hover: string; question: string } {
    if (isAtMergeEdits) {
        return {
            label: 'Skip edits',
            hover: `Keeps the new merge without the edits from ${shortHash}, and continues the rebase`,
            question: `Skip the edits from ${shortHash}?`
        }
    }
    const merge = mergedName === undefined ? '' : `, so nothing from ${mergedName} is merged,`
    return {
        label: 'Skip commit',
        hover: `Leaves out ${shortHash}${merge} and continues the rebase`,
        question: `Skip ${shortHash}?`
    }
}

/** What skipping throws away, for a count of changed files that is unknown (null) or more than 0. */
export function skipLossText(changedCount: number | null): string {
    const files = changedCount === null ? '' : ` in ${fileCountText(changedCount)}`
    return `What you changed${files} since git stopped will be lost.`
}
