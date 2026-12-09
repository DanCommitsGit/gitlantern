import { useCallback, useEffect, useState } from 'react'
import type { FileChange } from '../../shared/repository-types'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useSelectedFileDiff, type SelectedFileDiff } from './use-selected-file-diff'

export interface CommitFiles extends SelectedFileDiff {
    // null until the commit's files arrive.
    files: FileChange[] | null
}

interface LoadedFiles {
    commitHash: string
    files: FileChange[]
}

// The file at `preferredPath` starts selected when the commit changes it.
export function useCommitFiles(commitHash: string | null, preferredPath: string | null = null): CommitFiles {
    const [loadedFiles, setLoadedFiles] = useState<LoadedFiles | null>(null)

    const files = loadedFiles?.commitHash === commitHash ? loadedFiles.files : null
    const readDiff = useCallback(
        (file: FileChange, showLarge: boolean, ignoreWhitespace: boolean) =>
            window.api.readCommitDiff(commitHash ?? '', file, showLarge, ignoreWhitespace),
        [commitHash]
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
        window.api.readCommitFiles(commitHash).then(
            (nextFiles) => {
                if (!isCurrent) return
                setLoadedFiles({ commitHash, files: nextFiles })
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
    }, [commitHash])

    return { files, ...selectedFileDiff }
}
