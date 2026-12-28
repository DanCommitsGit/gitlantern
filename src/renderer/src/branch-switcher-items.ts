import type { SwitchTarget } from '../../shared/git-actions'
import type { Branch, RemoteBranch } from '../../shared/repository-types'
import { fuzzyFilter } from '../../shared/text-search'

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

// What picking a branch in the switcher does with it.
export type SwitcherPurpose = 'switch' | 'compare' | 'merge' | 'squash' | 'rebase' | 'rename' | 'delete'

function newestFirst(first: { committedAt: number }, second: { committedAt: number }): number {
    return second.committedAt - first.committedAt
}

// With nothing typed: local branches, then remote branches, each newest first. With text typed: those branches whose
// names loosely match it, best match first, local and remote mixed. The current branch is left out, except for renaming.
// For switching, a remote branch with a local branch of the same name is left out, and text that isn't the name of a
// local branch also offers to create a branch by that name. Renaming and deleting list no remote branches;
// joining and comparing list all.
export function switcherGroups(
    query: string,
    branches: Branch[],
    remoteBranches: RemoteBranch[],
    currentBranchName: string | null,
    purpose: SwitcherPurpose = 'switch'
): SwitcherGroup[] {
    const typedName = query.trim()
    const localNames = new Set(branches.map((branch) => branch.name))

    const localItems: SwitcherItem[] = branches
        .filter((branch) => purpose === 'rename' || branch.name !== currentBranchName)
        .toSorted(newestFirst)
        .map((branch) => ({
            kind: 'switch',
            target: { name: branch.name, isRemote: false },
            committedAt: branch.committedAt
        }))
    const offersRemoteBranches = purpose !== 'rename' && purpose !== 'delete'
    const remoteItems: SwitcherItem[] = (offersRemoteBranches ? remoteBranches : [])
        .filter((branch) => purpose !== 'switch' || !localNames.has(localNameOf(branch.name)))
        .toSorted(newestFirst)
        .map((branch) => ({
            kind: 'switch',
            target: { name: branch.name, isRemote: true },
            committedAt: branch.committedAt
        }))

    const groups: SwitcherGroup[] = []
    if (purpose === 'switch' && typedName !== '' && !localNames.has(typedName)) {
        groups.push({ value: '', items: [{ kind: 'create', branchName: typedName }] })
    }
    const branchItems = fuzzyFilter([...localItems, ...remoteItems], typedName, ['target.name'])
    if (branchItems.length > 0) {
        groups.push({ value: typedName === '' ? 'Branches' : 'Matching', items: branchItems })
    }
    return groups
}
