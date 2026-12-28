import type { BranchJoinRequest } from '../../shared/git-actions'

// What the current branch is called in labels: its name, or HEAD when no branch is checked out.
export function currentBranchLabel(branchName: string | null): string {
    return branchName ?? 'HEAD'
}

const LONGEST_BRANCH_NAME_IN_MENU = 32

// A branch name short enough for a menu item. A long one loses its middle, because names often differ at either end.
export function shortBranchName(branchName: string): string {
    if (branchName.length <= LONGEST_BRANCH_NAME_IN_MENU) return branchName
    const keptAtEnd = 12
    const keptAtStart = LONGEST_BRANCH_NAME_IN_MENU - keptAtEnd - 1
    return `${branchName.slice(0, keptAtStart)}…${branchName.slice(-keptAtEnd)}`
}

// "Merge of fix", "Squash of fix" or "Rebase of main onto fix".
export function joinTitle(request: BranchJoinRequest, currentName: string): string {
    return request.join === 'rebase'
        ? `Rebase of ${currentName} onto ${request.branchName}`
        : `${request.join === 'merge' ? 'Merge' : 'Squash'} of ${request.branchName}`
}

export function refusedJoinTitle(request: BranchJoinRequest, currentName: string): string {
    return request.join === 'rebase'
        ? `Git didn't rebase ${currentName} onto ${request.branchName}`
        : `Git didn't ${request.join} ${request.branchName}`
}

/** Introduces the paths a merge is expected to conflict in. A folder's path ends with a slash. */
export function expectedConflictsHeading(paths: string[]): string {
    const hasFolder = paths.some((path) => path.endsWith('/'))
    if (paths.length === 1) return `Git expects a conflict in this ${hasFolder ? 'folder' : 'file'}:`
    return hasFolder ? 'Git expects conflicts here:' : 'Git expects conflicts in these files:'
}
