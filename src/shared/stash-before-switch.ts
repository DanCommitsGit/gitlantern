import { stashAction, type GitAction } from './git-actions'
import type { RepositoryStatus } from './repository-types'

// Includes untracked files only when one of them is in the way of the switch.
export function stashBeforeSwitchAction(
    status: Pick<RepositoryStatus, 'branchName' | 'unstaged'>,
    overwrittenPaths: string[]
): GitAction {
    const includeUntracked = status.unstaged.some(
        (change) => change.status === '?' && overwrittenPaths.includes(change.path)
    )
    const message = status.branchName === null ? 'Before switching' : `${status.branchName}: before switching`
    return stashAction(message, includeUntracked)
}
