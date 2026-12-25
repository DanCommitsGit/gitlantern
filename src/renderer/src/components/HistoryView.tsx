import { useEffect, useState } from 'react'
import type { CommitMessage } from '../../../shared/commit-message'
import type { CommandRecord } from '../../../shared/command-record'
import type { SwitchTarget } from '../../../shared/git-actions'
import type { Commit, LogScope } from '../../../shared/history-types'
import type { Branch, Remote, RepositoryStatus, Stash, Tag } from '../../../shared/repository-types'
import type { BranchMenu } from '../branch-menu-items'
import { currentBranchLabel } from '../branch-join-text'
import { uncommittedCountsOf } from '../changed-files'
import type { NewHashes } from '../../../shared/rewrite-types'
import type { CommitMenuActions } from '../commit-menu-items'
import type { FileHistoryRequest } from '../file-history'
import type { FileSelection } from '../selected-change'
import type { FormMessage } from '../remaining-commits-state'
import type { StashActions } from '../use-stash-actions'
import type { RebaseListPlace } from '../use-rebase-list-place'
import type { RebaseListOptions } from '../use-rebase-list'
import { useSettings } from '../settings/settings-context'
import type { TypedLogRequest } from '../typed-log-request'
import { useGraphColorRefs } from '../use-graph-color-refs'
import { useCommitLog } from '../use-commit-log'
import { BranchComparisonView } from './BranchComparisonView'
import { CommitDetail } from './CommitDetail'
import { CommitListSplit } from './CommitListSplit'
import { CommitLog } from './CommitLog'
import { DiffMessage } from './DiffMessage'
import { FileHistoryView } from './FileHistoryView'
import { RebaseListView } from './RebaseListView'
import { RemainingCommitsView } from './RemainingCommitsView'
import { ReflogView } from './ReflogView'
import { TypedLogView } from './TypedLogView'
import { UncommittedDetail } from './UncommittedDetail'

// A commit to select in the log. Each request is a new object, so asking for the same commit again selects it again.
export interface CommitToShow {
    hash: string
}

// A scope to show in the log, without remembering it. Each request is a new object.
export interface ScopeToShow {
    scope: LogScope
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
    status: RepositoryStatus
    /** The commits History shows when the repository opens. */
    initialLogScope: LogScope
    /** History reads the log again each time this changes. */
    refreshCount: number
    commitToShow: CommitToShow | null
    scopeToShow: ScopeToShow | null
    // The typed command whose commits show in place of the log; null shows the log.
    typedLog: TypedLogRequest | null
    onCloseTypedLog(): void
    // The hashes the last rewrite changed, so a selected commit that was rewritten stays selected.
    newHashes: NewHashes | null
    stashToShow: StashToShow | null
    // The repository's current stashes. A shown stash missing from this list stops being shown.
    stashes: Stash[]
    // The branch the current branch is compared with; null shows the log.
    comparedBranch: SwitchTarget | null
    // The file whose history shows in place of the log; null shows the log.
    fileHistory: FileHistoryRequest | null
    // True shows the reflog in place of the log.
    isReflogOpen: boolean
    branches: Branch[]
    tags: Tag[]
    remotes: Remote[]
    stashActions: StashActions
    // Which list of commits to rebase shows in place of the log, if any.
    rebaseList: RebaseListPlace
    // Cancel or Escape in the list of remaining commits, and a save of it.
    onRemainingClose(): void
    onRemainingSaved(stoppedMessage: CommitMessage | null): void
    // The commit form's message for the stopped commit, when it was edited.
    stoppedFormMessage: FormMessage | null
    onRebaseStopped: RebaseListOptions['onStopped']
    onRebaseFinished: RebaseListOptions['onFinished']
    // A commit to select in the log without changing what the log lists.
    commitToSelect: CommitToShow | null
    branchMenu: BranchMenu
    commitActions: CommitMenuActions
    // The commit actions for a move in the reflog.
    reflogActions: CommitMenuActions
    onRecord(record: CommandRecord): void
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    // Opens Changes, selecting `selection` unless it is null.
    onOpenChanges(selection: FileSelection | null): void
    // Opens the list of branches to compare the current branch with, under `button`.
    onCompare(button: HTMLElement): void
    onCloseComparison(): void
    onCloseFileHistory(): void
    onOpenReflog(): void
    onCloseReflog(): void
    // Selects a commit in the whole log.
    onShowCommit(commitHash: string): void
}

type CommitHistoryProps = Pick<
    HistoryViewProps,
    | 'isShown'
    | 'status'
    | 'initialLogScope'
    | 'refreshCount'
    | 'commitToShow'
    | 'scopeToShow'
    | 'commitToSelect'
    | 'newHashes'
    | 'stashToShow'
    | 'stashes'
    | 'stashActions'
    | 'branchMenu'
    | 'onRecord'
    | 'runCommand'
    | 'onOpenChanges'
    | 'commitActions'
    | 'onCompare'
    | 'onOpenReflog'
>

function CommitHistory({
    isShown,
    status,
    initialLogScope,
    refreshCount,
    commitToShow,
    scopeToShow,
    commitToSelect,
    newHashes,
    stashToShow,
    stashes,
    stashActions,
    branchMenu,
    onRecord,
    runCommand,
    onOpenChanges,
    commitActions,
    onCompare,
    onOpenReflog
}: CommitHistoryProps): React.JSX.Element {
    const log = useCommitLog(initialLogScope, isShown, refreshCount, onRecord)
    // The commit picked in the log; null selects the uncommitted changes row while it shows, or else the newest commit.
    const [selectedHash, setSelectedHash] = useState<string | null>(null)
    // The last commitToShow acted on.
    const [shownRequest, setShownRequest] = useState<CommitToShow | null>(null)
    // The last scopeToShow acted on.
    const [shownScope, setShownScope] = useState<ScopeToShow | null>(null)
    // The last newHashes acted on.
    const [followedHashes, setFollowedHashes] = useState<NewHashes | null>(null)
    // The last commitToSelect acted on.
    const [selectedRequest, setSelectedRequest] = useState<CommitToShow | null>(null)
    // The last stashToShow acted on.
    const [shownStashRequest, setShownStashRequest] = useState<StashToShow | null>(null)
    // Whether the detail shows the stash in shownStashRequest instead of the selected commit.
    const [isStashShown, setIsStashShown] = useState(false)
    const { logStyle, commitDetailPlace } = useSettings().settings
    // Falls back to the newest commit, so there is always one to show.
    const selectedCommit =
        log.commits?.find((commit) => commit.hash === selectedHash) ?? log.commits?.[0] ?? null
    const { commits, listedQuery, hasMore, loadMore } = log
    const graphColorRefs = useGraphColorRefs(status)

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
    if (scopeToShow !== shownScope) {
        setShownScope(scopeToShow)
        if (scopeToShow !== null) {
            log.setScope(scopeToShow.scope)
            log.setSearch('')
            setSelectedHash(null)
            setIsStashShown(false)
        }
    }
    if (newHashes !== followedHashes) {
        setFollowedHashes(newHashes)
        if (selectedHash !== null) setSelectedHash(newHashes?.[selectedHash] ?? selectedHash)
    }
    if (commitToSelect !== selectedRequest) {
        setSelectedRequest(commitToSelect)
        if (commitToSelect !== null) {
            setSelectedHash(commitToSelect.hash)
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
    const uncommittedCounts = uncommittedCountsOf(status)
    // Hidden while searching, since the changes aren't a match.
    const isUncommittedShown =
        uncommittedCounts.length > 0 && status.headHash !== null && log.appliedSearch === ''
    const isUncommittedSelected = isUncommittedShown && selectedHash === null && shownStash === undefined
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
            isShown={isShown}
            log={log}
            selectedHash={
                shownStash === undefined && !isUncommittedSelected ? (selectedCommit?.hash ?? null) : null
            }
            uncommitted={
                isUncommittedShown && status.headHash !== null
                    ? {
                          counts: uncommittedCounts,
                          headHash: status.headHash,
                          isSelected: isUncommittedSelected,
                          onSelect: () => {
                              setSelectedHash(null)
                              setIsStashShown(false)
                          }
                      }
                    : null
            }
            showGraph={logStyle === 'graph'}
            graphColorRefs={graphColorRefs}
            isCompact={commitDetailPlace === 'right'}
            branchMenu={branchMenu}
            commitActions={commitActions}
            onSelect={(hash) => {
                setSelectedHash(hash)
                setIsStashShown(false)
            }}
            onCompare={onCompare}
            onOpenReflog={onOpenReflog}
        />
    )
    const detailCommit = shownStash === undefined ? selectedCommit : commitOfStash(shownStash)
    const commitDetail = isUncommittedSelected ? (
        <UncommittedDetail
            status={status}
            place={commitDetailPlace}
            runCommand={runCommand}
            onOpenChanges={onOpenChanges}
        />
    ) : (
        detailCommit && (
            <CommitDetail
                commit={detailCommit}
                place={commitDetailPlace}
                onRestoreFromStash={shownStash && ((file) => stashActions.openRestoreFile(shownStash, file))}
                canReword={shownStash === undefined}
            />
        )
    )

    return (
        <CommitListSplit
            place={commitDetailPlace}
            separatorLabel="Resize commit log"
            list={commitLog}
            detail={commitDetail}
        />
    )
}

export function HistoryView({
    comparedBranch,
    fileHistory,
    isReflogOpen,
    typedLog,
    onCloseTypedLog,
    branches,
    remotes,
    stashActions,
    reflogActions,
    onCloseComparison,
    onCloseFileHistory,
    onCloseReflog,
    onShowCommit,
    rebaseList,
    onRebaseStopped,
    onRebaseFinished,
    onRemainingClose,
    onRemainingSaved,
    stoppedFormMessage,
    ...historyProps
}: HistoryViewProps): React.JSX.Element {
    if (!historyProps.status.hasCommits) {
        return (
            <section className="pane flex-1">
                <DiffMessage
                    title="No commits yet"
                    message="This repository is empty. Your first commit will show up here."
                />
            </section>
        )
    }
    const isLogShown =
        comparedBranch === null &&
        fileHistory === null &&
        typedLog === null &&
        !isReflogOpen &&
        rebaseList.openList === null
    // The log stays mounted, so closing the comparison, file history or rebase list returns to the same commit.
    return (
        <>
            <div className={isLogShown ? 'contents' : 'hidden'}>
                <CommitHistory
                    {...historyProps}
                    stashActions={stashActions}
                    isShown={historyProps.isShown && isLogShown}
                />
            </div>
            {rebaseList.openList?.kind === 'remaining' && (
                <RemainingCommitsView
                    key={rebaseList.openList.openingNumber}
                    isShown={historyProps.isShown}
                    status={historyProps.status}
                    branchMenu={historyProps.branchMenu}
                    refreshCount={historyProps.refreshCount}
                    runCommand={historyProps.runCommand}
                    formMessage={stoppedFormMessage}
                    onClose={onRemainingClose}
                    onEditedChange={rebaseList.setEdited}
                    onRunningChange={rebaseList.setRunning}
                    onSaved={onRemainingSaved}
                    onOver={rebaseList.close}
                />
            )}
            {rebaseList.openList?.kind === 'rebase' && (
                <RebaseListView
                    key={rebaseList.openList.openingNumber}
                    from={rebaseList.openList.from}
                    isShown={historyProps.isShown}
                    status={historyProps.status}
                    branchMenu={historyProps.branchMenu}
                    branches={branches}
                    tags={historyProps.tags}
                    refreshCount={historyProps.refreshCount}
                    runCommand={historyProps.runCommand}
                    onClose={() => rebaseList.leave()}
                    onEditedChange={rebaseList.setEdited}
                    onRunningChange={rebaseList.setRunning}
                    onStopped={onRebaseStopped}
                    onFinished={onRebaseFinished}
                />
            )}
            {fileHistory !== null && (
                <FileHistoryView
                    request={fileHistory}
                    isShown={historyProps.isShown}
                    status={historyProps.status}
                    refreshCount={historyProps.refreshCount}
                    branchMenu={historyProps.branchMenu}
                    commitActions={historyProps.commitActions}
                    onRecord={historyProps.onRecord}
                    runCommand={historyProps.runCommand}
                    onOpenChanges={historyProps.onOpenChanges}
                    onShowCommit={onShowCommit}
                    onClose={onCloseFileHistory}
                />
            )}
            {typedLog !== null && (
                <TypedLogView
                    key={typedLog.line}
                    request={typedLog}
                    isShown={historyProps.isShown}
                    status={historyProps.status}
                    refreshCount={historyProps.refreshCount}
                    newHashes={historyProps.newHashes}
                    branchMenu={historyProps.branchMenu}
                    commitActions={historyProps.commitActions}
                    onRecord={historyProps.onRecord}
                    onClose={onCloseTypedLog}
                />
            )}
            {isReflogOpen && (
                <ReflogView
                    isShown={historyProps.isShown}
                    status={historyProps.status}
                    refreshCount={historyProps.refreshCount}
                    branches={branches}
                    remotes={remotes}
                    commitActions={reflogActions}
                    stashActions={stashActions}
                    onRecord={historyProps.onRecord}
                    runCommand={historyProps.runCommand}
                    onClose={onCloseReflog}
                />
            )}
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
