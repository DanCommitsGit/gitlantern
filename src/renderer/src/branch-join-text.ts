import type { BranchJoinRequest } from '../../shared/git-actions'

// What the current branch is called in labels: its name, or HEAD when no branch is checked out.
export function currentBranchLabel(branchName: string | null): string {
    return branchName ?? 'HEAD'
}

// "Merge of fix".
export function joinTitle(request: BranchJoinRequest): string {
    return `Merge of ${request.branchName}`
}

export function refusedJoinTitle(request: BranchJoinRequest): string {
    return `Git didn't ${request.join} ${request.branchName}`
}
