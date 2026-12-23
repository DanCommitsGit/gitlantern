import { Undo2 } from 'lucide-react'
import { useMemo, type ReactNode } from 'react'
import type { FileChange } from '../../../shared/repository-types'
import type { Commit } from '../../../shared/history-types'
import type { CommitDetailPlace } from '../../../shared/settings'
import { useOpenFileHistory } from '../file-history'
import { historyFileMenuItems } from '../file-menu-items'
import { useExistingPaths } from '../use-existing-paths'
import { useCommitFiles } from '../use-commit-files'
import { ChangedFileList } from './ChangedFileList'
import { DiffMessage } from './DiffMessage'
import { DiffView } from './DiffView'
import { DetailPanes } from './DetailPanes'
import type { PopupMenuItem } from '../popup-menu-item'
import { CommitSummary } from './CommitSummary'

interface CommitDetailProps {
    commit: Commit
    place: CommitDetailPlace
    // The file that starts selected when the commit changes it, instead of the first.
    preferredPath?: string
    // Set when `commit` is a stash, to list the untracked files too and offer to restore each file.
    onRestoreFromStash?(file: FileChange): void
    canReword?: boolean
    // Takes the place of the message, author, date and hash.
    summary?: ReactNode
}

export function CommitDetail({
    commit,
    place,
    preferredPath,
    onRestoreFromStash,
    canReword = true,
    summary
}: CommitDetailProps): React.JSX.Element {
    const commitFiles = useCommitFiles(commit.hash, preferredPath, onRestoreFromStash !== undefined)
    const { files, selectedFile } = commitFiles
    const filePaths = useMemo(() => files?.map((file) => file.path) ?? null, [files])
    const existingPaths = useExistingPaths(filePaths)
    const openFileHistory = useOpenFileHistory()
    const menuItemsOf = (file: FileChange): PopupMenuItem[] => {
        const version = commitFiles.versionOf(file)
        const items = historyFileMenuItems(
            version.commitHash,
            file,
            existingPaths?.has(file.path) ?? false,
            openFileHistory
        )
        if (onRestoreFromStash === undefined) return items
        const restore = {
            label: 'Restore…',
            icon: Undo2,
            preview: null,
            onSelect: () => onRestoreFromStash(file)
        }
        return [restore, ...items]
    }

    const diffView = (
        <DiffView
            file={selectedFile}
            titleMenuItems={selectedFile === null ? [] : menuItemsOf(selectedFile)}
            diff={commitFiles.diff}
            onShowLarge={commitFiles.showLargeDiff}
            diffCommand="show"
        >
            {files?.length === 0 && (
                <DiffMessage title="No files changed" message="This commit changes no files." />
            )}
        </DiffView>
    )

    return (
        <DetailPanes
            place={place}
            summary={summary ?? <CommitSummary commit={commit} canReword={canReword} />}
            files={(className) => (
                <ChangedFileList
                    files={files}
                    selectedPath={selectedFile?.path ?? null}
                    className={className}
                    menuItemsOf={menuItemsOf}
                    onSelect={commitFiles.selectFile}
                />
            )}
            diff={diffView}
        />
    )
}
