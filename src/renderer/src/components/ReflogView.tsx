import { useCallback, useDeferredValue, useMemo, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { ReflogMove, ReflogSource } from '../../../shared/reflog-types'
import { raiseNotification, resolveNotifications } from '../notifications/raise-notification'
import type { Branch, Remote, RepositoryStatus } from '../../../shared/repository-types'
import type { CommitMenuActions } from '../commit-menu-items'
import type { ReflogFilter } from '../reflog-filter'
import { searchMoves, searchOldStashes } from '../reflog-search'
import { listedMoves } from '../reflog-text'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSearchFocus } from '../search/use-search-focus'
import type { StashActions } from '../use-stash-actions'
import { useSettings } from '../settings/settings-context'
import { useRecordedRead } from '../use-recorded-read'
import { CommitDetail } from './CommitDetail'
import { DeleteReflogEntriesDialog } from './DeleteReflogEntriesDialog'
import { DiffMessage } from './DiffMessage'
import { OldStashList } from './OldStashList'
import { ReflogBar } from './ReflogBar'
import { ReflogList } from './ReflogList'
import { ResizableSplit } from './ResizableSplit'

// How many reflog entries are read at first. Scrolling to the end doubles the number.
const FIRST_PAGE_SIZE = 1000

interface ReflogViewProps {
    isShown: boolean
    status: RepositoryStatus
    /** The reflog is read again each time this changes. */
    refreshCount: number
    branches: Branch[]
    remotes: Remote[]
    commitActions: CommitMenuActions
    stashActions: Pick<StashActions, 'isRunning' | 'putBack'>
    onRecord(record: CommandRecord): void
    runCommand(command: () => Promise<CommandRecord>): Promise<CommandRecord | null>
    onClose(): void
}

/** The moves of HEAD or a branch, newest first, and the selected move's commit. */
export function ReflogView({
    isShown,
    status,
    refreshCount,
    branches,
    remotes,
    commitActions,
    stashActions,
    onRecord,
    runCommand,
    onClose
}: ReflogViewProps): React.JSX.Element {
    const { commitDetailPlace } = useSettings().settings
    const [pickedSource, setPickedSource] = useState<ReflogSource>({ kind: 'head' })
    const [pickedFilter, setPickedFilter] = useState<ReflogFilter>('all')
    const [pickedStashHash, setPickedStashHash] = useState<string | null>(null)
    const [pickedId, setPickedId] = useState<string | null>(null)
    const [search, setSearch] = useState('')
    // The move whose dialog is open, with the reflog it was picked from.
    const [deleting, setDeleting] = useState<{ source: ReflogSource; move: ReflogMove } | null>(null)

    async function deleteEntries(from: ReflogSource, move: ReflogMove): Promise<void> {
        setDeleting(null)
        const record = await runCommand(() => window.api.deleteReflogEntries(from, move.entries))
        if (record === null) return
        if (record.exitCode === 0) resolveNotifications(NOTIFICATION_SOURCES.reflog)
        else
            raiseNotification(
                'error',
                record.output || `${record.typedCommand} failed`,
                NOTIFICATION_SOURCES.reflog
            )
    }
    const appliedSearch = useDeferredValue(search.trim())
    const { isSearchFocused, focusHandlers } = useSearchFocus()

    const branchNames = useMemo(() => branches.map((branch) => branch.name), [branches])
    const remoteBranchNames = useMemo(
        () => remotes.flatMap((remote) => remote.branches.map((branch) => branch.name)),
        [remotes]
    )
    const namesOfKind = pickedSource.kind === 'remote' ? remoteBranchNames : branchNames
    // A deleted branch has no reflog, so the list goes back to HEAD's.
    const kind = pickedSource.kind
    const name =
        pickedSource.kind !== 'head' && namesOfKind.includes(pickedSource.name) ? pickedSource.name : null
    const source = useMemo<ReflogSource>(
        () => (kind === 'head' || name === null ? { kind: 'head' } : { kind, name }),
        [kind, name]
    )
    // Old stashes are offered only with HEAD's reflog.
    const filter = pickedFilter === 'old-stashes' && source.kind !== 'head' ? 'all' : pickedFilter
    const lostOnly = filter === 'lost'
    const [pageSize, setPageSize] = useState(FIRST_PAGE_SIZE)
    // A search or Lost commits could miss older entries, so both read the whole reflog.
    const limit = appliedSearch !== '' || lostOnly ? null : pageSize
    const readReflog = useCallback(
        async () => ({ ...(await window.api.readReflog(source, limit)), limit }),
        [source, limit]
    )
    const reflog = useRecordedRead(
        JSON.stringify(source),
        readReflog,
        isShown,
        refreshCount,
        onRecord,
        NOTIFICATION_SOURCES.reflog,
        String(limit)
    )
    const hasMore = reflog?.hasMore ?? false
    const loadMore = reflog?.hasMore && reflog.limit === pageSize ? () => setPageSize(pageSize * 2) : null
    // Read only while shown, because git has to walk the whole repository to find them.
    const oldStashes = useRecordedRead(
        filter === 'old-stashes' ? 'old-stashes' : null,
        window.api.readOldStashes,
        isShown,
        refreshCount,
        onRecord,
        NOTIFICATION_SOURCES.oldStashes
    )
    const allOldStashes = oldStashes?.stashes ?? null
    const stashList = useMemo(
        () => (allOldStashes === null ? null : searchOldStashes(allOldStashes, appliedSearch)),
        [allOldStashes, appliedSearch]
    )
    const selectedStash = stashList?.find((stash) => stash.hash === pickedStashHash) ?? stashList?.[0] ?? null
    const allMoves = reflog?.moves ?? null
    const moves = useMemo(
        () => (allMoves === null ? null : searchMoves(listedMoves(allMoves, lostOnly), appliedSearch)),
        [allMoves, lostOnly, appliedSearch]
    )
    // Falls back to the first row, so there is always a commit to show.
    const selected = moves?.find((listed) => listed.id === pickedId) ?? moves?.[0] ?? null

    const resetBlockedReason =
        source.kind === 'branch' && source.name !== status.branchName
            ? `Switch to ${source.name} first`
            : null
    // You can't switch to a remote branch, so the button names the branch it resets.
    const resetLabel =
        source.kind === 'remote' ? `Reset ${status.branchName ?? 'HEAD'} to here…` : 'Reset branch to here…'

    let listContent: React.ReactNode = null
    if (filter === 'old-stashes') {
        if (stashList !== null && stashList.length > 0) {
            listContent = (
                <OldStashList
                    stashes={stashList}
                    selectedHash={selectedStash?.hash ?? null}
                    isRunning={stashActions.isRunning}
                    onSelect={setPickedStashHash}
                    onPutBack={stashActions.putBack}
                />
            )
        } else if (stashList !== null) {
            listContent =
                appliedSearch === '' ? (
                    <DiffMessage title="No old stashes" message="Stashes you pop or drop show up here." />
                ) : (
                    <DiffMessage title="No old stashes found" message="Nothing matches this search." />
                )
        }
    } else if (moves !== null && moves.length > 0) {
        listContent = (
            <ReflogList
                moves={moves}
                source={source}
                selectedId={selected?.id ?? null}
                commitActions={commitActions}
                resetBlockedReason={resetBlockedReason}
                resetLabel={resetLabel}
                onSelect={setPickedId}
                onDelete={(listed) => setDeleting({ source, move: listed.move })}
                onReachEnd={loadMore}
            />
        )
    } else if (moves !== null && hasMore) {
        // No empty message until the whole reflog has been read.
        listContent = null
    } else if (moves !== null && appliedSearch !== '') {
        listContent = (
            <DiffMessage
                title={lostOnly ? 'No lost commits found' : 'No moves found'}
                message="Nothing matches this search."
            />
        )
    } else if (moves !== null) {
        listContent = lostOnly ? (
            <DiffMessage title="No lost commits" message="Nothing here needs getting back." />
        ) : (
            <DiffMessage
                title="The reflog is empty"
                message={`Git hasn't recorded any moves of ${source.kind === 'head' ? 'HEAD' : source.name}.`}
            />
        )
    }

    const list = (
        <>
            <ReflogBar
                isShown={isShown}
                branchNames={branchNames}
                remoteBranchNames={remoteBranchNames}
                source={source}
                filter={filter}
                search={search}
                onSearch={setSearch}
                searchFocusHandlers={focusHandlers}
                onChooseSource={setPickedSource}
                onChooseFilter={setPickedFilter}
                onClose={onClose}
            />
            <SearchHighlight query={appliedSearch} mode="fuzzy" isSearchFocused={isSearchFocused}>
                {listContent}
            </SearchHighlight>
            {deleting !== null && (
                <DeleteReflogEntriesDialog
                    source={deleting.source}
                    move={deleting.move}
                    onDelete={() => void deleteEntries(deleting.source, deleting.move)}
                    onCancel={() => setDeleting(null)}
                />
            )}
        </>
    )
    let shownCommit = selected?.move.commit ?? null
    // Without its parents, a stash's commit shows the stashed changes and not a merge.
    if (filter === 'old-stashes') shownCommit = selectedStash && { ...selectedStash, parentHashes: [] }
    const detail = shownCommit && (
        <CommitDetail
            key={shownCommit.hash}
            commit={shownCommit}
            place={commitDetailPlace}
            canReword={filter !== 'old-stashes'}
        />
    )

    return commitDetailPlace === 'under' ? (
        <section className="pane flex-1">
            <ResizableSplit
                sizeSetting="logHeightPercent"
                separatorLabel="Resize reflog"
                className="min-h-0 flex-1"
                first={<div className="flex min-h-0 min-w-0 flex-1 flex-col">{list}</div>}
                second={detail ?? <section className="pane flex-1" />}
            />
        </section>
    ) : (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel="Resize reflog"
            className="min-w-0 flex-1"
            first={<section className="pane flex-1">{list}</section>}
            second={detail ?? <section className="pane flex-1" />}
        />
    )
}
