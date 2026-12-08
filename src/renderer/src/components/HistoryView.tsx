import { useEffect, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { BranchJoinMenu } from '../branch-join-menu'
import { currentBranchLabel } from '../branch-join-text'
import { useSettings } from '../settings/settings-context'
import { useCommitLog } from '../use-commit-log'
import { BranchComparisonView } from './BranchComparisonView'
import { CommitDetail } from './CommitDetail'
import { CommitLog } from './CommitLog'
import { DiffMessage } from './DiffMessage'

// A commit to select in the log. Each request is a new object, so asking for the same commit again selects it again.
export interface CommitToShow {
    hash: string
}

interface HistoryViewProps {
    isShown: boolean
    hasCommits: boolean
    /** History reads the log again each time this changes. */
    refreshCount: number
    commitToShow: CommitToShow | null
    // The branch the current branch is compared with; null shows the log.
    comparedBranch: SwitchTarget | null
    joinMenu: BranchJoinMenu
    isSwitching: boolean
    onRecord(record: CommandRecord): void
    onCreateTag(commitHash: string): void
    // Opens the list of branches to compare the current branch with, under `button`.
    onCompare(button: HTMLElement): void
    onSwitch(target: SwitchTarget): void
    onCloseComparison(): void
}

type CommitHistoryProps = Pick<
    HistoryViewProps,
    'isShown' | 'refreshCount' | 'commitToShow' | 'onRecord' | 'onCreateTag' | 'onCompare'
>

function CommitHistory({
    isShown,
    refreshCount,
    commitToShow,
    onRecord,
    onCreateTag,
    onCompare
}: CommitHistoryProps): React.JSX.Element {
    const log = useCommitLog(isShown, refreshCount, onRecord)
    const [selectedHash, setSelectedHash] = useState<string | null>(null)
    // The last commitToShow acted on.
    const [shownRequest, setShownRequest] = useState<CommitToShow | null>(null)
    const { logStyle, commitDetailPlace } = useSettings().settings
    // Falls back to the newest commit, so there is always one to show.
    const selectedCommit =
        log.commits?.find((commit) => commit.hash === selectedHash) ?? log.commits?.[0] ?? null
    const { commits, listedQuery, hasMore, loadMore } = log

    // All branches and no search, so the log lists every commit a tag can point to.
    if (commitToShow !== shownRequest) {
        setShownRequest(commitToShow)
        if (commitToShow !== null) {
            log.setScope('all-branches')
            log.setSearch('')
            setSelectedHash(commitToShow.hash)
        }
    }
    // More pages load until the asked-for commit is listed, while it is still the one selected.
    const isLoadingShownCommit =
        shownRequest !== null &&
        selectedHash === shownRequest.hash &&
        listedQuery?.scope === 'all-branches' &&
        listedQuery.search === '' &&
        commits !== null &&
        !commits.some((commit) => commit.hash === shownRequest.hash) &&
        hasMore

    useEffect(() => {
        if (isLoadingShownCommit) loadMore()
    }, [isLoadingShownCommit, loadMore])

    const commitLog = (
        <CommitLog
            log={log}
            selectedHash={selectedCommit?.hash ?? null}
            showGraph={logStyle === 'graph'}
            isCompact={commitDetailPlace === 'right'}
            onSelect={setSelectedHash}
            onCreateTag={onCreateTag}
            onCompare={onCompare}
        />
    )
    const commitDetail = selectedCommit && <CommitDetail commit={selectedCommit} place={commitDetailPlace} />

    return commitDetailPlace === 'under' ? (
        <section className="pane flex-1">
            <div className="flex min-h-0 flex-1 flex-col">{commitLog}</div>
            {commitDetail}
        </section>
    ) : (
        <>
            <section className="pane w-80 flex-none">{commitLog}</section>
            {commitDetail ?? <section className="pane flex-1" />}
        </>
    )
}

export function HistoryView({
    hasCommits,
    comparedBranch,
    joinMenu,
    isSwitching,
    onSwitch,
    onCloseComparison,
    ...historyProps
}: HistoryViewProps): React.JSX.Element {
    if (!hasCommits) {
        return (
            <section className="pane flex-1">
                <DiffMessage
                    title="No commits yet"
                    message="This repository is empty. Your first commit will show up here."
                />
            </section>
        )
    }
    // The log stays mounted, so closing the comparison returns to the same commit.
    return (
        <>
            <div className={comparedBranch === null ? 'contents' : 'hidden'}>
                <CommitHistory {...historyProps} isShown={historyProps.isShown && comparedBranch === null} />
            </div>
            {comparedBranch !== null && (
                <BranchComparisonView
                    baseName={currentBranchLabel(joinMenu.currentBranchName)}
                    comparedBranch={comparedBranch}
                    isShown={historyProps.isShown}
                    refreshCount={historyProps.refreshCount}
                    joinMenu={joinMenu}
                    isSwitching={isSwitching}
                    onRecord={historyProps.onRecord}
                    onCreateTag={historyProps.onCreateTag}
                    onPickBranch={historyProps.onCompare}
                    onSwitch={onSwitch}
                    onClose={onCloseComparison}
                />
            )}
        </>
    )
}
