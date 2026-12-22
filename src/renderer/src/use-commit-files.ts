import { useCallback, useEffect, useState } from 'react'
import type { FileChange, StashFiles } from '../../shared/repository-types'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useSelectedFileDiff, type SelectedFileDiff } from './use-selected-file-diff'

export interface CommitFiles extends SelectedFileDiff {
    // null until the commit's files arrive.
    files: FileChange[] | null
    // Where to read `file` from. A stash keeps untracked files in another commit.
    versionOf(file: FileChange): FileVersion
}

interface FileVersion {
    commitHash: string
    change: FileChange
}

interface LoadedFiles {
    commitHash: string
    files: FileChange[]
    untrackedCommitHash: string | null
}

async function readFiles(commitHash: string, isStash: boolean): Promise<StashFiles> {
    if (isStash) return window.api.readStashFiles(commitHash)
    return { files: await window.api.readCommitFiles(commitHash), untrackedCommitHash: null }
}

// The file at `preferredPath` starts selected when the commit changes it.
export function useCommitFiles(
    commitHash: string | null,
    preferredPath: string | null = null,
    isStash = false
): CommitFiles {
    const [loadedFiles, setLoadedFiles] = useState<LoadedFiles | null>(null)

    const loaded = loadedFiles?.commitHash === commitHash ? loadedFiles : null
    const files = loaded?.files ?? null
    const untrackedCommitHash = loaded?.untrackedCommitHash ?? null
    const versionOf = useCallback(
        (file: FileChange): FileVersion =>
            file.status === '?' && untrackedCommitHash !== null
                ? { commitHash: untrackedCommitHash, change: { path: file.path, status: 'A' } }
                : { commitHash: commitHash ?? '', change: file },
        [commitHash, untrackedCommitHash]
    )
    const readDiff = useCallback(
        (file: FileChange, showLarge: boolean, ignoreWhitespace: boolean) => {
            const version = versionOf(file)
            return window.api.readCommitDiff(version.commitHash, version.change, showLarge, ignoreWhitespace)
        },
        [versionOf]
    )
    const selectedFileDiff = useSelectedFileDiff(
        commitHash,
        files,
        readDiff,
        NOTIFICATION_SOURCES.commitDiff,
        preferredPath
    )

    useEffect(() => {
        if (commitHash === null) return

        let isCurrent = true
        readFiles(commitHash, isStash).then(
            (next) => {
                if (!isCurrent) return
                setLoadedFiles({ commitHash, ...next })
                resolveNotifications(NOTIFICATION_SOURCES.commitFiles)
            },
            (error) => {
                if (isCurrent) {
                    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitFiles)
                }
            }
        )
        return () => {
            isCurrent = false
        }
    }, [commitHash, isStash])

    return { files, versionOf, ...selectedFileDiff }
}
