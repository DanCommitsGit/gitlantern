import type { FileStatus } from './repository-types'

/**
 * Whether an unstaged change is a file git has no content for yet: untracked, or with only the name in the index after
 * `git add --intent-to-add` or `git reset -N`. Git can call such a file renamed or copied.
 */
export function isNewUnstagedFile(status: FileStatus): boolean {
    return status === '?' || status === 'A' || status === 'R' || status === 'C'
}
