import { useMemo } from 'react'
import type { FileChange } from '../../../shared/repository-types'
import type { Commit } from '../../../shared/history-types'
import type { CommitDetailPlace } from '../../../shared/settings'
import { pathLabelOf } from '../changed-files'
import { historyFileMenuItems } from '../file-menu-items'
import { useExistingPaths } from '../use-existing-paths'
import { useCommitFiles } from '../use-commit-files'
import { ChangedFileList } from './ChangedFileList'
import { DiffMessage } from './DiffMessage'
import { DiffView } from './DiffView'
import { ResizableSplit } from './ResizableSplit'
import type { RowMenuItem } from './RowMenu'
import { CommitSummary } from './CommitSummary'

interface CommitDetailProps {
    commit: Commit
    place: CommitDetailPlace
}

export function CommitDetail({ commit, place }: CommitDetailProps): React.JSX.Element {
    const commitFiles = useCommitFiles(commit.hash)
    const { files, selectedFile } = commitFiles
    const filePaths = useMemo(() => files?.map((file) => file.path) ?? null, [files])
    const existingPaths = useExistingPaths(filePaths)
    const menuItemsOf = (file: FileChange): RowMenuItem[] =>
        historyFileMenuItems(commit.hash, file, existingPaths?.has(file.path) ?? false)

    const summaryAndFiles = (
        <>
            <CommitSummary commit={commit} />
            <ChangedFileList
                files={files}
                selectedPath={selectedFile?.path ?? null}
                className={
                    place === 'under'
                        ? 'list-scroll'
                        : 'max-h-36 flex-none overflow-auto border-b border-line'
                }
                menuItemsOf={menuItemsOf}
                onSelect={commitFiles.selectFile}
            />
        </>
    )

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

    return place === 'under' ? (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel="Resize file list"
            className="min-h-0 min-w-0 flex-1"
            first={<section className="pane flex-1">{summaryAndFiles}</section>}
            second={diffView}
        />
    ) : (
        <section className="pane min-w-0 flex-1">
            {summaryAndFiles}
            {diffView}
        </section>
    )
}
