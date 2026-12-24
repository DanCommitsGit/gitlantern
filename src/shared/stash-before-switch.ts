import { isNewUnstagedFile } from './file-status'
import { stashAction, type BranchJoin, type GitAction } from './git-actions'
import type { RepositoryStatus } from './repository-types'

// Includes untracked files only when one of them is in the way. `doing` names what the stash makes room for, as in
// "main: before switching".
export function stashBeforeSwitchAction(
    status: Pick<RepositoryStatus, 'branchName' | 'unstaged'>,
    overwrittenPaths: string[],
    doing = 'switching'
): GitAction {
    const includeUntracked = status.unstaged.some(
        (change) => isNewUnstagedFile(change.status) && overwrittenPaths.includes(change.path)
    )
    const message = status.branchName === null ? `Before ${doing}` : `${status.branchName}: before ${doing}`
    return stashAction(message, includeUntracked)
}

const JOIN_DOING: Record<BranchJoin, string> = { merge: 'merging', squash: 'squashing', rebase: 'rebasing' }

export function stashBeforeJoinAction(
    status: Pick<RepositoryStatus, 'branchName' | 'unstaged'>,
    overwrittenPaths: string[],
    join: BranchJoin
): GitAction {
    return stashBeforeSwitchAction(status, overwrittenPaths, JOIN_DOING[join])
}
