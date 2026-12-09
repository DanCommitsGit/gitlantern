import { createContext, useContext } from 'react'
import type { Commit } from '../../shared/history-types'
import type { FileChange, RepositoryStatus } from '../../shared/repository-types'

/** What the right side of a file's history shows: the selected commit's changes, or the blame of the file. */
export type FileHistoryView = 'diff' | 'blame'

/** A file's history to open in History. Each request is a new object, so asking for the same file again opens it again. */
export interface FileHistoryRequest {
    path: string
    // The commit it was opened from, which starts selected; null to select the newest change.
    commitHash: string | null
    view: FileHistoryView
}

export const OpenFileHistoryContext = createContext<(request: FileHistoryRequest) => void>(() => {})

export function useOpenFileHistory(): (request: FileHistoryRequest) => void {
    return useContext(OpenFileHistoryContext)
}

/** `status` with only the uncommitted changes to the file at `path`. */
export function statusOfFile(status: RepositoryStatus, path: string): RepositoryStatus {
    const isFile = (change: FileChange): boolean => change.path === path
    return { ...status, unstaged: status.unstaged.filter(isFile), staged: status.staged.filter(isFile) }
}

/** The version of a file a blame reads: the file on disk, or its version in a commit or just before it. */
export type BlameTarget =
    | { kind: 'working-tree'; path: string }
    | { kind: 'commit'; path: string; commitHash: string; fromParent: boolean }

/**
 * The newest version of the file: the file on disk while it's there and the history is the current branch's, otherwise
 * the newest commit's version, or the one before it when that commit deletes the file. null when there is none.
 */
export function blameTargetOf(
    path: string,
    commits: Commit[],
    fileStatus: RepositoryStatus,
    isCurrentBranch: boolean
): BlameTarget | null {
    const uncommitted = [...fileStatus.unstaged, ...fileStatus.staged]
    const isDeletedOnDisk = uncommitted.some((change) => change.status === 'D')
    const newest = commits.at(0)
    if (isCurrentBranch && !isDeletedOnDisk && (uncommitted.length > 0 || newest?.file?.status !== 'D')) {
        return newest === undefined && uncommitted.length === 0 ? null : { kind: 'working-tree', path }
    }
    if (newest === undefined) return null
    return {
        kind: 'commit',
        path: newest.file?.path ?? path,
        commitHash: newest.hash,
        fromParent: newest.file?.status === 'D'
    }
}
