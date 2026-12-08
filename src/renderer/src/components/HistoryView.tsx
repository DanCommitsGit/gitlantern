import { useEffect, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { Commit } from '../../../shared/history-types'
import type { Stash } from '../../../shared/repository-types'
import type { BranchMenu } from '../branch-menu-items'
import { currentBranchLabel } from '../branch-join-text'
import type { CommitMenuActions } from '../commit-menu-items'
import { useSettings } from '../settings/settings-context'
import { useCommitLog } from '../use-commit-log'
import { BranchComparisonView } from './BranchComparisonView'
import { CommitDetail } from './CommitDetail'
import { CommitLog } from './CommitLog'
import { DiffMessage } from './DiffMessage'
import { ResizableSplit } from './ResizableSplit'

// A commit to select in the log. Each request is a new object, so asking for the same commit again selects it again.
export interface CommitToShow {
    hash: string
}

// A stash to show in the commit detail. Each click makes a new object, so clicking the same stash again shows it again.
export interface StashToShow {
    stash: Stash
}

// The stash as the commit git made for it, which CommitDetail shows like any other.
function commitOfStash(stash: Stash): Commit {
    return {
        hash: stash.hash,
        parentHashes: [],
        refs: [],
        subject: stash.message,
        body: '',
        authorName: stash.authorName,
        authorEmail: stash.authorEmail,
        authorDate: stash.authorDate,
        committerDate: stash.authorDate
    }
}

interface HistoryViewProps {
    isShown: boolean
    hasCommits: boolean
    /** History reads the log again each time this changes. */
    refreshCount: number
    commitToShow: CommitToShow | null
    stashToShow: StashToShow | null
    // The repository's current stashes. A shown stash missing from this list stops being shown.
    stashes: Stash[]
    // The branch the current branch is compared with; null shows the log.
    comparedBranch: SwitchTarget | null
    branchMenu: BranchMenu
    commitActions: CommitMenuActions
    onRecord(record: CommandRecord): void
    // Opens the list of branches to compare the current branch with, under `button`.
    onCompare(button: HTMLElement): void
    onCloseComparison(): void
}

type CommitHistoryProps = Pick<
    HistoryViewProps,
    | 'isShown'
    | 'refreshCount'
    | 'commitToShow'
    | 'stashToShow'
    | 'stashes'
    | 'branchMenu'
    | 'onRecord'
    | 'commitActions'
    | 'onCompare'
>

function CommitHistory({
    isShown,
    refreshCount,
    commitToShow,
    stashToShow,
    stashes,
    branchMenu,
    onRecord,
    commitActions,
    onCompare
}: CommitHistoryProps): React.JSX.Element {
    const log = useCommitLog(isShown, refreshCount, onRecord)
    const [selectedHash, setSelectedHash] = useState<string | null>(null)
    // The last commitToShow acted on.
    const [shownRequest, setShownRequest] = useState<CommitToShow | null>(null)
    // The last stashToShow acted on.
    const [shownStashRequest, setShownStashRequest] = useState<StashToShow | null>(null)
    // Whether the detail shows the stash in shownStashRequest instead of the selected commit.
    const [isStashShown, setIsStashShown] = useState(false)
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
            setIsStashShown(false)
        }
    }
    if (stashToShow !== shownStashRequest) {
        setShownStashRequest(stashToShow)
        if (stashToShow !== null) setIsStashShown(true)
    }
    const shownStash =
        isStashShown && shownStashRequest !== null
            ? stashes.find((stash) => stash.hash === shownStashRequest.stash.hash)
            : undefined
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
            selectedHash={shownStash === undefined ? (selectedCommit?.hash ?? null) : null}
            showGraph={logStyle === 'graph'}
            isCompact={commitDetailPlace === 'right'}
            branchMenu={branchMenu}
            commitActions={commitActions}
            onSelect={(hash) => {
                setSelectedHash(hash)
                setIsStashShown(false)
            }}
            onCompare={onCompare}
        />
    )
    const detailCommit = shownStash === undefined ? selectedCommit : commitOfStash(shownStash)
    const commitDetail = detailCommit && <CommitDetail commit={detailCommit} place={commitDetailPlace} />

    return commitDetailPlace === 'under' ? (
        <section className="pane flex-1">
            <ResizableSplit
                sizeSetting="logHeightPercent"
                separatorLabel="Resize commit log"
                className="min-h-0 flex-1"
                first={<div className="flex min-h-0 min-w-0 flex-1 flex-col">{commitLog}</div>}
                second={commitDetail}
            />
        </section>
    ) : (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel="Resize commit log"
            className="min-w-0 flex-1"
            first={<section className="pane flex-1">{commitLog}</section>}
            second={commitDetail ?? <section className="pane flex-1" />}
        />
    )
}

export function HistoryView({
    hasCommits,
    comparedBranch,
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
                    baseName={currentBranchLabel(historyProps.branchMenu.currentBranchName)}
                    comparedBranch={comparedBranch}
                    isShown={historyProps.isShown}
                    refreshCount={historyProps.refreshCount}
                    branchMenu={historyProps.branchMenu}
                    onRecord={historyProps.onRecord}
                    commitActions={historyProps.commitActions}
                    onPickBranch={historyProps.onCompare}
                    onClose={onCloseComparison}
                />
            )}
        </>
    )
}
