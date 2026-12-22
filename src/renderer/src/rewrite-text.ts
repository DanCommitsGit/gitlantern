import type { OperationKind } from '../../shared/repository-types'
import type { RewriteBlock } from '../../shared/rewrite-types'

export const REWORD_EXPLANATION = "Changes this commit's message"

const NAMED_KEEPERS = 2

/** Why a commit can't be rewritten, or null when it can. */
export function rewriteBlockedReason(
    block: RewriteBlock | null,
    operationKind: OperationKind | null,
    branchName: string | null
): string | null {
    if (operationKind !== null) return `Finish or abort the ${operationKind} first`
    if (block === null) return null
    return branchName === null ? 'Not part of HEAD' : `Not on ${branchName}`
}

/** Which branches and tags still have the old commit, such as "fix and v1.2 keep the old commit." */
export function keptByText(names: string[]): string {
    if (names.length === 1) return `${names[0]} keeps the old commit.`
    const listed =
        names.length === NAMED_KEEPERS
            ? names.join(' and ')
            : `${names.slice(0, NAMED_KEEPERS).join(', ')} and ${names.length - NAMED_KEEPERS} more`
    return `${listed} keep the old commit.`
}
