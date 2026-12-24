import type { OperationKind } from '../../shared/repository-types'
import { REWRITE_BLOCK_REASONS, type RewriteBlock, type RewriteKind } from '../../shared/rewrite-blocks'

export const REWORD_EXPLANATION = "Changes this commit's message"
export const SQUASH_EXPLANATION = 'Combines this commit with the one before it'
export const DROP_EXPLANATION = 'Removes this commit and its changes from the branch'
export const REBASE_EXPLANATION = 'Reorders, rewords, combines or drops this commit and newer ones'
export const STASH_CONFLICT_WARNING = 'Your uncommitted changes now conflict. They are also saved in Stashes.'

const MOST_NAMES_LISTED = 2

/** Why a commit can't be rewritten, or null when it can. */
export function rewriteBlockedReason(
    kind: RewriteKind,
    block: RewriteBlock | null,
    operationKind: OperationKind | null,
    branchName: string | null
): string | null {
    if (operationKind !== null) return `Finish or abort the ${operationKind} first`
    if (block === null) return null
    if (block !== 'not-on-current-branch') {
        return REWRITE_BLOCK_REASONS[kind === 'reword' ? 'squash' : kind][block] ?? null
    }
    return branchName === null ? 'Not part of HEAD' : `Not on ${branchName}`
}

// Such as "fix", "fix and v1.2" or "fix, v1.2 and 14 more".
function listedNames(names: string[]): string {
    if (names.length <= MOST_NAMES_LISTED) return names.join(' and ')
    return `${names.slice(0, MOST_NAMES_LISTED).join(', ')} and ${names.length - MOST_NAMES_LISTED} more`
}

/** Which branches and tags still have what was rewritten, such as "fix and v1.2 keep the old commit." */
export function keptByText(names: string[], kept: 'commit' | 'commits'): string {
    return `${listedNames(names)} ${names.length === 1 ? 'keeps' : 'keep'} the old ${kept}.`
}

/** The label of the checkbox that moves other branches along. */
export function moveBranchesText(names: string[]): string {
    return `Also move ${listedNames(names)} to the new ${names.length === 1 ? 'commit' : 'commits'}`
}

/** Every branch name, when the checkbox label leaves some out; otherwise null. */
export function unlistedBranchesText(names: string[]): string | null {
    return names.length > MOST_NAMES_LISTED ? names.join(', ') : null
}
