import { useEffect, useState } from 'react'
import type { FileChange, FileDiff } from '../../shared/repository-types'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { useSettings } from './settings/settings-context'

export type ReadFileDiff = (
    file: FileChange,
    showLarge: boolean,
    ignoreWhitespace: boolean
) => Promise<FileDiff>

export interface SelectedFileDiff {
    selectedFile: FileChange | null
    diff: FileDiff | null
    selectFile(path: string): void
    showLargeDiff(): void
}

interface LoadedDiff {
    sourceKey: string
    path: string
    diff: FileDiff
}

// The diff of the selected file in `files`, or else of the file at `preferredPath`, or else of the first file.
// `sourceKey` names what the files belong to, such as a commit hash, and is null when there is nothing to read.
// `readDiff` must keep its identity while `sourceKey` stays the same.
export function useSelectedFileDiff(
    sourceKey: string | null,
    files: FileChange[] | null,
    readDiff: ReadFileDiff,
    notificationSource: string,
    preferredPath: string | null = null
): SelectedFileDiff {
    const [selectedPath, setSelectedPath] = useState<string | null>(null)
    const [loadedDiff, setLoadedDiff] = useState<LoadedDiff | null>(null)
    const [largeDiffKey, setLargeDiffKey] = useState<string | null>(null)
    const { ignoreWhitespace } = useSettings().settings

    const selectedFile =
        files?.find((file) => file.path === selectedPath) ??
        files?.find((file) => file.path === preferredPath) ??
        files?.[0] ??
        null

    useEffect(() => {
        if (sourceKey === null || selectedFile === null) return

        let isCurrent = true
        const showLarge = largeDiffKey === `${sourceKey}:${selectedFile.path}`
        readDiff(selectedFile, showLarge, ignoreWhitespace).then(
            (diff) => {
                if (!isCurrent) return
                setLoadedDiff({ sourceKey, path: selectedFile.path, diff })
                resolveNotifications(notificationSource)
            },
            (error) => {
                if (isCurrent) raiseNotification('error', errorMessage(error), notificationSource)
            }
        )
        return () => {
            isCurrent = false
        }
    }, [sourceKey, selectedFile, largeDiffKey, ignoreWhitespace, readDiff, notificationSource])

    const isDiffCurrent =
        loadedDiff !== null && loadedDiff.sourceKey === sourceKey && loadedDiff.path === selectedFile?.path

    return {
        selectedFile,
        diff: isDiffCurrent ? loadedDiff.diff : null,
        selectFile: setSelectedPath,
        showLargeDiff: () =>
            setLargeDiffKey(selectedFile === null ? null : `${sourceKey}:${selectedFile.path}`)
    }
}
