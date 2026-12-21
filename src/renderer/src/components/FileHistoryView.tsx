import { useCallback, useMemo, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { RepositoryStatus } from '../../../shared/repository-types'
import type { BranchMenu } from '../branch-menu-items'
import { uncommittedCountsOf } from '../changed-files'
import { commitMenuItems, type CommitMenuActions } from '../commit-menu-items'
import {
    blameTargetOf,
    statusOfFile,
    type FileHistoryRequest,
    type FileHistoryView as View
} from '../file-history'
import type { FileSelection } from '../selected-change'
import { useSettings } from '../settings/settings-context'
import { useRecordedRead } from '../use-recorded-read'
import { BlameView } from './BlameView'
import { CommitDetail } from './CommitDetail'
import { CommitTable } from './CommitTable'
import { DiffMessage } from './DiffMessage'
import { FileHistoryBar } from './FileHistoryBar'
import type { PopupMenuItem } from '../popup-menu-item'
import { ResizableSplit } from './ResizableSplit'
import { UncommittedDetail } from './UncommittedDetail'

interface FileHistoryViewProps {
    request: FileHistoryRequest
    isShown: boolean
    status: RepositoryStatus
    /** The history and blame are read again each time this changes. */
    refreshCount: number
    branchMenu: BranchMenu
    commitActions: CommitMenuActions
    onRecord(record: CommandRecord): void
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    // Opens Changes, selecting `selection` unless it is null.
    onOpenChanges(selection: FileSelection | null): void
    // Shows a commit that isn't in this history in the whole log.
    onShowCommit(commitHash: string): void
    onClose(): void
}

/** The commits that changed one file, with the selected commit's changes or the blame of the file beside them. */
export function FileHistoryView({
    request,
    isShown,
    status,
    refreshCount,
    branchMenu,
    commitActions,
    onRecord,
    runCommand,
    onOpenChanges,
    onShowCommit,
    onClose
}: FileHistoryViewProps): React.JSX.Element {
    const { path, commitHash: requestedHash } = request
    const { commitDetailPlace } = useSettings().settings
    const [shownRequest, setShownRequest] = useState(request)
    const [view, setView] = useState<View>(request.view)
    // A commit hash, null for the uncommitted changes, or undefined until a row is picked.
    const [pickedHash, setPickedHash] = useState<string | null | undefined>(undefined)

    if (request !== shownRequest) {
        setShownRequest(request)
        setView(request.view)
        setPickedHash(undefined)
    }

    const readLog = useCallback(() => window.api.readFileLog(path, requestedHash), [path, requestedHash])
    const log = useRecordedRead(
        JSON.stringify([path, requestedHash]),
        readLog,
        isShown,
        refreshCount,
        onRecord,
        NOTIFICATION_SOURCES.fileHistory
    )
    const commits = log?.commits ?? null
    const isCurrentBranch = log?.startHash === null

    const fileStatus = useMemo(() => statusOfFile(status, path), [status, path])
    const uncommittedCounts = uncommittedCountsOf(fileStatus)
    const isUncommittedShown = uncommittedCounts.length > 0 && isCurrentBranch && status.headHash !== null

    const isListed = (hash: string | null | undefined): boolean =>
        hash === null ? isUncommittedShown : commits?.some((commit) => commit.hash === hash) === true
    const selectedHash: string | null | undefined = isListed(pickedHash)
        ? pickedHash
        : isListed(requestedHash)
          ? requestedHash
          : isUncommittedShown
            ? null
            : commits?.[0]?.hash
    const selectedCommit = commits?.find((commit) => commit.hash === selectedHash) ?? null

    const blameTarget = useMemo(
        () => (commits === null ? null : blameTargetOf(path, commits, fileStatus, isCurrentBranch)),
        [path, commits, fileStatus, isCurrentBranch]
    )
    const readBlame = useCallback(
        () =>
            blameTarget?.kind === 'commit'
                ? window.api.readFileBlame(blameTarget.path, blameTarget.commitHash, blameTarget.fromParent)
                : window.api.readFileBlame(path, null, false),
        [blameTarget, path]
    )
    const blame = useRecordedRead(
        blameTarget === null ? null : JSON.stringify(blameTarget),
        readBlame,
        isShown && view === 'blame',
        refreshCount,
        onRecord,
        NOTIFICATION_SOURCES.fileBlame
    )

    const menuItemsOf = useCallback(
        (hash: string): PopupMenuItem[] => {
            const commit = commits?.find((listed) => listed.hash === hash)
            return commit === undefined ? [] : commitMenuItems(commit, commitActions)
        },
        [commits, commitActions]
    )
    const pickBlamedCommit = useCallback(
        (hash: string | null) => {
            const isInList =
                hash === null ? isUncommittedShown : commits?.some((commit) => commit.hash === hash)
            if (isInList) {
                setPickedHash(hash)
                setView('diff')
            } else if (hash !== null) {
                onShowCommit(hash)
            }
        },
        [commits, isUncommittedShown, onShowCommit]
    )

    const bar = (
        <FileHistoryBar
            path={path}
            startHash={log?.startHash ?? null}
            view={view}
            onChooseView={setView}
            onClose={onClose}
        />
    )

    const list = (
        <CommitTable
            commits={commits}
            hasMore={false}
            loadMore={() => {}}
            graph={null}
            search={{ query: '', isFocused: false }}
            sideNames={null}
            selectedHash={selectedHash ?? null}
            uncommitted={
                isUncommittedShown && status.headHash !== null
                    ? {
                          counts: uncommittedCounts,
                          headHash: status.headHash,
                          isSelected: selectedHash === null,
                          onSelect: () => setPickedHash(null)
                      }
                    : null
            }
            isCompact={commitDetailPlace === 'right'}
            emptyMessage={
                <DiffMessage
                    title="No commits found"
                    message={
                        isCurrentBranch
                            ? 'No commit on the current branch changes this file.'
                            : 'No commit changes this file.'
                    }
                />
            }
            onSelect={setPickedHash}
            branchMenu={branchMenu}
            commitActions={commitActions}
        />
    )

    let detail: React.ReactNode = null
    if (view === 'blame') {
        detail = (
            <BlameView
                target={blameTarget}
                blame={commits === null ? null : blame}
                highlightedHash={selectedHash}
                menuItemsOf={menuItemsOf}
                onPickCommit={pickBlamedCommit}
            />
        )
    } else if (selectedHash === null) {
        detail = (
            <UncommittedDetail
                status={fileStatus}
                place={commitDetailPlace}
                runCommand={runCommand}
                onOpenChanges={onOpenChanges}
            />
        )
    } else if (selectedCommit !== null) {
        detail = (
            <CommitDetail
                key={selectedCommit.hash}
                commit={selectedCommit}
                place={commitDetailPlace}
                preferredPath={selectedCommit.file?.path ?? path}
            />
        )
    }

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
                    second={detail ?? <section className="pane flex-1" />}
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
            second={detail ?? <section className="pane flex-1" />}
        />
    )
}
