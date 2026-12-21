import type { Branch } from './repository-types'

export interface BranchSyncText {
    // Shown at the right of the branch row, such as "origin → forgejo".
    label: string
    // The full detail, such as "Pulls from origin/main. Pushes to forgejo."
    description: string
}

// What to show for a branch that pulls from one remote and pushes to another; null when both are the same remote or
// either is missing.
export function branchSyncTextOf(
    branch: Pick<Branch, 'upstream' | 'pullRemote' | 'pushRemote'>
): BranchSyncText | null {
    const { upstream, pullRemote, pushRemote } = branch
    if (pullRemote === null || pushRemote === null || pullRemote === pushRemote) return null
    return {
        label: `${pullRemote} → ${pushRemote}`,
        description: `Pulls from ${upstream}. Pushes to ${pushRemote}.`
    }
}
