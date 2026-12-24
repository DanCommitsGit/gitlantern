import { isNewUnstagedFile } from './file-status'
import { stashAction, type GitAction } from './git-actions'
import type { FileChange, Operation, RepositoryStatus } from './repository-types'

export interface StashRequest {
    message: string
    // The changed, untracked or ignored files to stash, or 'staged' for only the staged changes.
    files: string[] | 'staged'
    keepStaged: boolean
}

export type StashPlan =
    // Only the staged changes: one command, no paths.
    | { kind: 'staged'; action: GitAction }
    | {
          // 'all' takes every tracked change with one command without paths.
          kind: 'all' | 'picked'
          action: GitAction
          // Paths to take out of a copy of the index that git stashes from. Empty when the stash can use the real
          // index.
          unstageInCopy: string[]
          // Paths to put back to HEAD in the real index after stashing from the copy.
          restorePaths: string[]
      }

// A staged rename covers its old path too.
function pathsOfChange(change: FileChange): string[] {
    return change.originalPath === undefined ? [change.path] : [change.originalPath, change.path]
}

// Only the name is in the index, as after `git add --intent-to-add`.
function hasOnlyName({ status }: FileChange): boolean {
    return status !== '?' && isNewUnstagedFile(status)
}

// The unstaged changes as git stash sees them without the names: the file is untracked, or ignored when .gitignore
// matches it, and the file git paired it with as renamed is deleted.
function withoutNames(unstaged: FileChange[], ignoredNames: readonly string[]): FileChange[] {
    return unstaged.flatMap((change) => {
        if (!hasOnlyName(change)) return [change]
        const added: FileChange[] = ignoredNames.includes(change.path)
            ? []
            : [{ path: change.path, status: '?' }]
        return change.status === 'R' && change.originalPath !== undefined
            ? [...added, { path: change.originalPath, status: 'D' }]
            : added
    })
}

export function planStash(
    { message, files: requestedFiles, keepStaged }: StashRequest,
    status: Pick<RepositoryStatus, 'staged' | 'unstaged'>,
    // The files with only a name in the index that .gitignore matches.
    ignoredNames: readonly string[] = []
): StashPlan {
    if (requestedFiles === 'staged')
        return { kind: 'staged', action: stashAction(message, false, { stagedOnly: true }) }

    const names = status.unstaged.filter(hasOnlyName)
    const unstaged = withoutNames(status.unstaged, ignoredNames)
    // Picking a renamed file takes the deletion at its old path too.
    const files = requestedFiles.flatMap((path) => {
        const renamed = names.find((change) => change.path === path && change.status === 'R')
        return renamed?.originalPath === undefined ? [path] : [path, renamed.originalPath]
    })
    const pickedNames = names.map((change) => change.path).filter((path) => files.includes(path))

    const picked = new Set(files)
    const untracked = unstaged.filter((change) => change.status === '?').map((change) => change.path)
    const tracked = new Set(
        [...status.staged, ...unstaged.filter((change) => change.status !== '?')].map((change) => change.path)
    )
    const pickedUntracked = untracked.filter((path) => picked.has(path))
    const ignored = files.filter((path) => !tracked.has(path) && !untracked.includes(path))
    const takesEveryTrackedChange = [...tracked].every((path) => picked.has(path))
    // Without paths, git takes either every untracked file or none.
    const takesAllOrNoUntracked = pickedUntracked.length === 0 || pickedUntracked.length === untracked.length
    if (takesEveryTrackedChange && takesAllOrNoUntracked && ignored.length === 0) {
        const stagedPaths = keepStaged ? [] : status.staged.flatMap(pathsOfChange)
        return planOf(
            'all',
            stashAction(message, pickedUntracked.length > 0, { keepStaged }),
            names.map((change) => change.path),
            names.length > 0 ? [...pickedNames, ...stagedPaths] : []
        )
    }

    const pickedStaged = status.staged.filter((change) => picked.has(change.path))
    // Git refuses a path the index doesn't have: a staged deletion, or the old path of a staged rename.
    const missingFromIndex = new Set(
        pickedStaged.flatMap((change) => {
            if (change.status === 'D') return [change.path]
            return change.status === 'R' && change.originalPath !== undefined ? [change.originalPath] : []
        })
    )
    const pickedPaths = [
        ...new Set(
            files.flatMap((path) => {
                const change = pickedStaged.find((staged) => staged.path === path)
                return change === undefined ? [path] : pathsOfChange(change)
            })
        )
    ]
    // With the staged changes staying, a path missing from the index has nothing to take out of the files.
    const stashedPaths = keepStaged ? pickedPaths.filter((path) => !missingFromIndex.has(path)) : pickedPaths
    if (stashedPaths.length === 0) {
        throw new Error("Staged deletions can't be stashed while Leave staged changes in place is on.")
    }

    const unstageInCopy = [
        ...names.map((change) => change.path),
        ...status.staged.filter((change) => !picked.has(change.path)).flatMap(pathsOfChange),
        ...(keepStaged ? [] : missingFromIndex)
    ]
    const action = stashAction(message, pickedUntracked.length > 0, {
        includeIgnored: ignored.length > 0,
        keepStaged,
        paths: stashedPaths
    })
    const stagedPaths = keepStaged ? [] : pickedStaged.flatMap(pathsOfChange)
    return planOf(
        'picked',
        action,
        unstageInCopy,
        unstageInCopy.length > 0 ? [...pickedNames, ...stagedPaths] : []
    )
}

function planOf(
    kind: 'all' | 'picked',
    action: GitAction,
    unstageInCopy: string[],
    restorePaths: string[]
): StashPlan {
    return {
        kind,
        action: unstageInCopy.length > 0 ? { ...action, differsFromTyped: true } : action,
        unstageInCopy,
        restorePaths
    }
}

/**
 * Whether making this stash changes what git does next in a stopped operation. A stash without paths ends a merge,
 * cherry-pick or revert. A rebase stays stopped, and skips its commit when the stash took every staged change. At a pause
 * no commit is waiting, so there is none to skip.
 */
export function stashAffectsOperation(
    operation: Pick<Operation, 'kind' | 'pause'>,
    plan: StashPlan,
    { files }: StashRequest,
    status: Pick<RepositoryStatus, 'staged'>
): boolean {
    if (operation.pause) return false
    if (plan.kind !== 'picked' || files === 'staged') return true
    if (operation.kind !== 'rebase' || status.staged.length === 0) return false
    return status.staged.every((change) => files.includes(change.path))
}
