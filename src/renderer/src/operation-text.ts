import type { CommitReplay } from '../../shared/git-actions'
import type { Operation, OperationKind } from '../../shared/repository-types'
import { shortHashOf } from '../../shared/short-hash'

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

/** The banner's title and the details after it, such as "stopped at a1b2c3d Add login form" and "1 file left". */
export function operationBannerText(
    operation: Operation | null,
    conflictCount: number
): { title: string; details: string[] } | null {
    if (operation === null) {
        return conflictCount === 0
            ? null
            : { title: `Conflicts in ${fileCountText(conflictCount)}`, details: [] }
    }
    const { stoppedAt } = operation
    return {
        title: titleOf(operation),
        details: [
            ...(stoppedAt === null ? [] : [`stopped at ${stoppedAt.shortHash} ${stoppedAt.summary}`]),
            conflictCount === 0 ? 'No conflicts left' : `${fileCountText(conflictCount)} left`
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

/** What aborting throws away, for a count of changed files that is unknown (null) or more than 0. */
export function abortLossText(operation: Operation): string {
    const count = operation.changedSinceStopCount
    const before = `before the ${operation.kind}`
    if (count === null) return `Files you changed since git stopped go back to how they were ${before}.`
    if (count === 1) return `The file you changed since git stopped goes back to how it was ${before}.`
    return `The ${count} files you changed since git stopped go back to how they were ${before}.`
}

export function skipHoverText(shortHash: string, mergedName: string | undefined): string {
    const merge = mergedName === undefined ? '' : `, so nothing from ${mergedName} is merged,`
    return `Leaves out ${shortHash}${merge} and continues the rebase`
}

/** What skipping throws away, for a count of changed files that is unknown (null) or more than 0. */
export function skipLossText(changedCount: number | null): string {
    const files = changedCount === null ? '' : ` in ${fileCountText(changedCount)}`
    return `What you changed${files} since git stopped will be lost.`
}
