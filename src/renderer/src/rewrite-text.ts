import type { OperationKind } from '../../shared/repository-types'
import { REWRITE_BLOCK_REASONS, type RewriteBlock } from '../../shared/rewrite-blocks'

export const REWORD_EXPLANATION = "Changes this commit's message"
export const SQUASH_EXPLANATION = 'Combines this commit with the one before it'

const NAMED_KEEPERS = 2

/** Why a commit can't be rewritten, or null when it can. */
export function rewriteBlockedReason(
    block: RewriteBlock | null,
    operationKind: OperationKind | null,
    branchName: string | null
): string | null {
    if (operationKind !== null) return `Finish or abort the ${operationKind} first`
    if (block === null) return null
    if (block !== 'not-on-current-branch') return REWRITE_BLOCK_REASONS[block]
    return branchName === null ? 'Not part of HEAD' : `Not on ${branchName}`
}

/** Which branches and tags still have what was rewritten, such as "fix and v1.2 keep the old commit." */
export function keptByText(names: string[], kept: 'commit' | 'commits'): string {
    if (names.length === 1) return `${names[0]} keeps the old ${kept}.`
    const listed =
        names.length === NAMED_KEEPERS
            ? names.join(' and ')
            : `${names.slice(0, NAMED_KEEPERS).join(', ')} and ${names.length - NAMED_KEEPERS} more`
    return `${listed} keep the old ${kept}.`
}
