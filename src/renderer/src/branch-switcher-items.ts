import type { SwitchTarget } from '../../shared/git-actions'
import type { Branch, RemoteBranch } from '../../shared/repository-types'

export type SwitcherItem =
    { kind: 'create'; branchName: string } | { kind: 'switch'; target: SwitchTarget; committedAt: number }

export interface SwitcherGroup {
    // The heading over the group; empty for the create row, which has none.
    value: string
    items: SwitcherItem[]
}

// "origin/fix/x" becomes "fix/x", the local branch that switching to it makes.
export function localNameOf(remoteBranchName: string): string {
    return remoteBranchName.slice(remoteBranchName.indexOf('/') + 1)
}

function newestFirst(first: { committedAt: number }, second: { committedAt: number }): number {
    return second.committedAt - first.committedAt
}

// Local branches, then remote branches that have no local branch of the same name, each newest first. The current
// branch is left out. Typed text that isn't the name of a local branch also offers to create a branch by that name.
export function switcherGroups(
    query: string,
    branches: Branch[],
    remoteBranches: RemoteBranch[],
    currentBranchName: string | null
): SwitcherGroup[] {
    const typedName = query.trim()
    const search = typedName.toLowerCase()
    const localNames = new Set(branches.map((branch) => branch.name))
    const matches = (name: string): boolean => name.toLowerCase().includes(search)

    const localItems: SwitcherItem[] = branches
        .filter((branch) => branch.name !== currentBranchName && matches(branch.name))
        .toSorted(newestFirst)
        .map((branch) => ({
            kind: 'switch',
            target: { name: branch.name, isRemote: false },
            committedAt: branch.committedAt
        }))
    const remoteItems: SwitcherItem[] = remoteBranches
        .filter((branch) => !localNames.has(localNameOf(branch.name)) && matches(branch.name))
        .toSorted(newestFirst)
        .map((branch) => ({
            kind: 'switch',
            target: { name: branch.name, isRemote: true },
            committedAt: branch.committedAt
        }))

    const groups: SwitcherGroup[] = []
    if (typedName !== '' && !localNames.has(typedName)) {
        groups.push({ value: '', items: [{ kind: 'create', branchName: typedName }] })
    }
    const branchItems = [...localItems, ...remoteItems]
    if (branchItems.length > 0) {
        groups.push({ value: typedName === '' ? 'Branches' : 'Matching', items: branchItems })
    }
    return groups
}
