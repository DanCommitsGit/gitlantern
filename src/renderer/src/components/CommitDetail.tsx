import type { Commit } from '../../../shared/history-types'
import type { CommitDetailPlace } from '../../../shared/settings'
import { pathLabelOf } from '../changed-files'
import { useCommitFiles } from '../use-commit-files'
import { ChangedFileList } from './ChangedFileList'
import { DiffMessage } from './DiffMessage'
import { DiffView } from './DiffView'
import { CommitSummary } from './CommitSummary'

interface CommitDetailProps {
    commit: Commit
    place: CommitDetailPlace
}

export function CommitDetail({ commit, place }: CommitDetailProps): React.JSX.Element {
    const commitFiles = useCommitFiles(commit.hash)
    const { files, selectedFile } = commitFiles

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
                onSelect={commitFiles.selectFile}
            />
        </>
    )

    const diffView = (
        <DiffView
            title={selectedFile && pathLabelOf(selectedFile)}
            diff={commitFiles.diff}
            onShowLarge={commitFiles.showLargeDiff}
        >
            {files?.length === 0 && (
                <DiffMessage title="No files changed" message="This commit changes no files." />
            )}
        </DiffView>
    )

    return place === 'under' ? (
        <div className="flex min-h-0 flex-1 border-t border-line">
            <section className="pane w-80 flex-none">{summaryAndFiles}</section>
            {diffView}
        </div>
    ) : (
        <section className="pane min-w-0 flex-1">
            {summaryAndFiles}
            {diffView}
        </section>
    )
}
