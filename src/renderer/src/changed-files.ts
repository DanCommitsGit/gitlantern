import type { FileChange, RepositoryStatus } from '../../shared/repository-types'
import { countOf } from '../../shared/count-text'

export type StagedState = 'unstaged' | 'partly-staged' | 'staged'

/** One file in the checkbox list, with whichever of its staged and unstaged changes exist. */
export interface ChangedFile {
    path: string
    staged?: FileChange
    unstaged?: FileChange
}

export function listChangedFiles(status: RepositoryStatus): ChangedFile[] {
    const files = new Map<string, ChangedFile>()
    for (const change of status.staged) files.set(change.path, { path: change.path, staged: change })
    for (const change of status.unstaged) {
        files.set(change.path, { ...files.get(change.path), path: change.path, unstaged: change })
    }
    return [...files.values()].sort((first, second) => (first.path < second.path ? -1 : 1))
}

export function pathLabelOf(change: FileChange): string {
    return change.originalPath ? `${change.originalPath} → ${change.path}` : change.path
}

export function fileNameAndFolderOf(path: string): { name: string; folder: string } {
    // git ends a folder's path with a slash, which stays part of the name.
    const nameStart = path.lastIndexOf('/', path.length - 2) + 1
    return { name: path.slice(nameStart), folder: path.slice(0, Math.max(nameStart - 1, 0)) }
}

export function stagedStateOf(file: ChangedFile): StagedState {
    if (file.unstaged === undefined) return 'staged'
    return file.staged === undefined ? 'unstaged' : 'partly-staged'
}

// A file deleted after staging is gone from the working tree, so its deletion is what shows.
export function displayedChangeOf(file: ChangedFile): FileChange {
    if (file.unstaged?.status === 'D') return file.unstaged
    return (file.staged ?? file.unstaged) as FileChange
}

// Files in conflict (status 'U') can't be restored.
export function restorableChangesOf(status: RepositoryStatus): FileChange[] {
    return status.unstaged.filter((change) => change.status !== 'U')
}

export interface UncommittedCount {
    // Such as "1 conflict", "3 unstaged" or "2 staged".
    text: string
    isConflict: boolean
}

/** How many files are in conflict, unstaged and staged, leaving out zeros. */
export function uncommittedCountsOf(status: RepositoryStatus): UncommittedCount[] {
    const conflictCount = status.unstaged.filter((change) => change.status === 'U').length
    const unstagedCount = status.unstaged.length - conflictCount
    return [
        ...(conflictCount > 0 ? [{ text: countOf(conflictCount, 'conflict'), isConflict: true }] : []),
        ...(unstagedCount > 0 ? [{ text: `${unstagedCount} unstaged`, isConflict: false }] : []),
        ...(status.staged.length > 0 ? [{ text: `${status.staged.length} staged`, isConflict: false }] : [])
    ]
}

/** How many files have changes to commit or restore before git can go on. */
export function countTrackedChanges({ staged, unstaged }: RepositoryStatus): number {
    const tracked = unstaged.filter((change) => change.status !== '?')
    return new Set([...staged, ...tracked].map((change) => change.path)).size
}

export function hasUnstagedTrackedChanges(unstaged: FileChange[]): boolean {
    return unstaged.some((change) => change.status !== '?')
}
