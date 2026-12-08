import type { Stash } from '../../shared/repository-types'

export interface StashGroup {
    // The branch the stashes were made on.
    branchName: string
    stashes: Stash[]
}

export interface GroupedStashes {
    // Stashes git recorded no branch for, such as ones made on a detached HEAD.
    ungrouped: Stash[]
    groups: StashGroup[]
}

// One group per branch, each placed where its newest stash falls in the list.
export function groupStashes(stashes: Stash[]): GroupedStashes {
    const ungrouped: Stash[] = []
    const groupsByBranchName = new Map<string, StashGroup>()
    for (const stash of stashes) {
        if (stash.branchName === null) {
            ungrouped.push(stash)
            continue
        }
        const group = groupsByBranchName.get(stash.branchName) ?? {
            branchName: stash.branchName,
            stashes: []
        }
        group.stashes.push(stash)
        groupsByBranchName.set(stash.branchName, group)
    }
    return { ungrouped, groups: [...groupsByBranchName.values()] }
}
