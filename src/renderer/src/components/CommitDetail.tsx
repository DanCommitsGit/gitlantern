import { useMemo } from 'react'
import type { FileChange } from '../../../shared/repository-types'
import type { Commit } from '../../../shared/history-types'
import type { CommitDetailPlace } from '../../../shared/settings'
import { pathLabelOf } from '../changed-files'
import { useOpenFileHistory } from '../file-history'
import { historyFileMenuItems } from '../file-menu-items'
import { useExistingPaths } from '../use-existing-paths'
import { useCommitFiles } from '../use-commit-files'
import { ChangedFileList } from './ChangedFileList'
import { DiffMessage } from './DiffMessage'
import { DiffView } from './DiffView'
import { DetailPanes } from './DetailPanes'
import type { RowMenuItem } from './RowMenu'
import { CommitSummary } from './CommitSummary'

interface CommitDetailProps {
    commit: Commit
    place: CommitDetailPlace
    // The file that starts selected when the commit changes it, instead of the first.
    preferredPath?: string
}

export function CommitDetail({ commit, place, preferredPath }: CommitDetailProps): React.JSX.Element {
    const commitFiles = useCommitFiles(commit.hash, preferredPath)
    const { files, selectedFile } = commitFiles
    const filePaths = useMemo(() => files?.map((file) => file.path) ?? null, [files])
    const existingPaths = useExistingPaths(filePaths)
    const openFileHistory = useOpenFileHistory()
    const menuItemsOf = (file: FileChange): RowMenuItem[] =>
        historyFileMenuItems(commit.hash, file, existingPaths?.has(file.path) ?? false, openFileHistory)

    const diffView = (
        <DiffView
            path={selectedFile?.path ?? null}
            title={selectedFile && pathLabelOf(selectedFile)}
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
            summary={<CommitSummary commit={commit} />}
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
