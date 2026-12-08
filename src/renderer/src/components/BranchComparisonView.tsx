import { useCallback, useMemo, useState } from 'react'
import type { BranchComparison, ComparedCommits } from '../../../shared/branch-comparison'
import type { CommandRecord } from '../../../shared/command-record'
import type { SwitchTarget } from '../../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { FileChange } from '../../../shared/repository-types'
import { comparisonTabs, emptyComparisonTabText, type ComparisonTab } from '../branch-comparison-tabs'
import type { BranchMenu } from '../branch-menu-items'
import type { CommitMenuActions } from '../commit-menu-items'
import { pathLabelOf } from '../changed-files'
import { useSettings } from '../settings/settings-context'
import { useComparisonSummary } from '../use-comparison-summary'
import { usePagedCommits, type ReadCommitPage } from '../use-paged-commits'
import { useSelectedFileDiff } from '../use-selected-file-diff'
import { ChangedFileList } from './ChangedFileList'
import { CommitDetail } from './CommitDetail'
import { CommitTable } from './CommitTable'
import { ComparisonBar } from './ComparisonBar'
import { DiffMessage } from './DiffMessage'
import { DiffView } from './DiffView'
import { ResizableSplit } from './ResizableSplit'

interface CommitsQuery {
    comparison: BranchComparison
    commits: ComparedCommits
}

const readComparedCommitsPage: ReadCommitPage<CommitsQuery> = (query, skip) =>
    window.api.readComparedCommits(query.comparison, query.commits, skip)

interface BranchComparisonViewProps {
    baseName: string
    comparedBranch: SwitchTarget
    isShown: boolean
    /** The comparison is read again each time this changes. */
    refreshCount: number
    branchMenu: BranchMenu
    onRecord(record: CommandRecord): void
    commitActions: CommitMenuActions
    onPickBranch(button: HTMLElement): void
    onClose(): void
}

export function BranchComparisonView({
    baseName,
    comparedBranch,
    isShown,
    refreshCount,
    branchMenu,
    onRecord,
    commitActions,
    onPickBranch,
    onClose
}: BranchComparisonViewProps): React.JSX.Element {
    const branchName = comparedBranch.name
    const comparison = useMemo(() => ({ baseName, branchName }), [baseName, branchName])
    const { comparedCommitsStyle, commitDetailPlace } = useSettings().settings
    const tabs = comparisonTabs(comparedCommitsStyle)
    const [chosenTab, setChosenTab] = useState<ComparisonTab>(tabs[0])
    // The chosen tab may be gone if the Compared commits setting changed.
    const tab = tabs.includes(chosenTab) ? chosenTab : tabs[0]
    const commitsTab = tab === 'files' ? null : tab
    const [selectedHash, setSelectedHash] = useState<string | null>(null)

    const summary = useComparisonSummary(comparison, isShown, refreshCount, onClose)
    const commitsQuery = useMemo(
        () => ({ comparison, commits: commitsTab ?? 'both' }),
        [comparison, commitsTab]
    )
    const pagedCommits = usePagedCommits(
        commitsQuery,
        readComparedCommitsPage,
        isShown && commitsTab !== null,
        refreshCount,
        onRecord
    )
    // Commits read for another tab or branch aren't shown while the new ones load.
    const commits = pagedCommits.listedQuery === commitsQuery ? pagedCommits.commits : null
    const selectedCommit = commits?.find((commit) => commit.hash === selectedHash) ?? commits?.[0] ?? null

    const files = summary?.files ?? null
    const readFileDiff = useCallback(
        (file: FileChange, showLarge: boolean, ignoreWhitespace: boolean) =>
            window.api.readComparedFileDiff(comparison, file, showLarge, ignoreWhitespace),
        [comparison]
    )
    const selectedFileDiff = useSelectedFileDiff(
        tab === 'files' ? `${baseName}...${branchName}` : null,
        files,
        readFileDiff,
        NOTIFICATION_SOURCES.branchComparison
    )
    const { selectedFile } = selectedFileDiff

    const emptyText = emptyComparisonTabText(tab, comparison)
    const emptyMessage = <DiffMessage title={emptyText.title} message={emptyText.message} />

    const bar = (
        <ComparisonBar
            comparison={comparison}
            comparedBranch={comparedBranch}
            summary={summary}
            tabs={tabs}
            selectedTab={tab}
            branchMenu={branchMenu}
            onSelectTab={setChosenTab}
            onPickBranch={onPickBranch}
            onClose={onClose}
        />
    )

    const list =
        commitsTab === null ? (
            <ChangedFileList
                files={files}
                selectedPath={selectedFile?.path ?? null}
                className="list-scroll"
                onSelect={selectedFileDiff.selectFile}
            />
        ) : (
            <CommitTable
                commits={commits}
                hasMore={pagedCommits.hasMore}
                loadMore={pagedCommits.loadMore}
                graph={null}
                search={{ query: '', isFocused: false }}
                sideNames={commitsTab === 'both' ? { base: baseName, branch: branchName } : null}
                selectedHash={selectedCommit?.hash ?? null}
                isCompact={commitDetailPlace === 'right'}
                emptyMessage={emptyMessage}
                onSelect={setSelectedHash}
                branchMenu={branchMenu}
                commitActions={commitActions}
            />
        )

    const detail =
        commitsTab === null ? (
            <DiffView
                path={selectedFile?.path ?? null}
                title={selectedFile && pathLabelOf(selectedFile)}
                diff={selectedFileDiff.diff}
                onShowLarge={selectedFileDiff.showLargeDiff}
            >
                {files?.length === 0 && emptyMessage}
            </DiffView>
        ) : (
            selectedCommit && <CommitDetail commit={selectedCommit} place={commitDetailPlace} />
        )

    if (commitDetailPlace === 'under') {
        return (
            <section className="pane flex-1">
                <ResizableSplit
                    sizeSetting="logHeightPercent"
                    separatorLabel="Resize commit list"
                    className="min-h-0 flex-1"
                    first={
                        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                            {bar}
                            {list}
                        </div>
                    }
                    second={detail}
                />
            </section>
        )
    }
    return (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel="Resize commit list"
            className="min-w-0 flex-1"
            first={
                <section className="pane flex-1">
                    {bar}
                    {list}
                </section>
            }
            second={
                commitsTab === null ? (
                    <section className="pane min-w-0 flex-1">{detail}</section>
                ) : (
                    (detail ?? <section className="pane flex-1" />)
                )
            }
        />
    )
}
