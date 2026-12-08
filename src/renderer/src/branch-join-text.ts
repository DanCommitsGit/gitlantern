import type { BranchJoinRequest } from '../../shared/git-actions'

// What the current branch is called in labels: its name, or HEAD when no branch is checked out.
export function currentBranchLabel(branchName: string | null): string {
    return branchName ?? 'HEAD'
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
