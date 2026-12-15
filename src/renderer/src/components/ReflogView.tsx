import { useCallback, useMemo, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { ReflogSource } from '../../../shared/reflog-types'
import type { Branch, Remote, RepositoryStatus } from '../../../shared/repository-types'
import type { CommitMenuActions } from '../commit-menu-items'
import { listedMoves } from '../reflog-text'
import { useSettings } from '../settings/settings-context'
import { useRecordedRead } from '../use-recorded-read'
import { CommitDetail } from './CommitDetail'
import { DiffMessage } from './DiffMessage'
import { ReflogBar } from './ReflogBar'
import { ReflogList } from './ReflogList'
import { ResizableSplit } from './ResizableSplit'

interface ReflogViewProps {
    isShown: boolean
    status: RepositoryStatus
    /** The reflog is read again each time this changes. */
    refreshCount: number
    branches: Branch[]
    remotes: Remote[]
    commitActions: CommitMenuActions
    onRecord(record: CommandRecord): void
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
    onRecord,
    onClose
}: ReflogViewProps): React.JSX.Element {
    const { commitDetailPlace } = useSettings().settings
    const [pickedSource, setPickedSource] = useState<ReflogSource>({ kind: 'head' })
    const [lostOnly, setLostOnly] = useState(false)
    const [pickedId, setPickedId] = useState<string | null>(null)

    const branchNames = branches.map((branch) => branch.name)
    const remoteBranchNames = remotes.flatMap((remote) => remote.branches.map((branch) => branch.name))
    const namesOfKind = pickedSource.kind === 'remote' ? remoteBranchNames : branchNames
    // A deleted branch has no reflog, so the list goes back to HEAD's.
    const kind = pickedSource.kind
    const name =
        pickedSource.kind !== 'head' && namesOfKind.includes(pickedSource.name) ? pickedSource.name : null
    const source = useMemo<ReflogSource>(
        () => (kind === 'head' || name === null ? { kind: 'head' } : { kind, name }),
        [kind, name]
    )
    const readReflog = useCallback(() => window.api.readReflog(source), [source])
    const reflog = useRecordedRead(
        JSON.stringify(source),
        readReflog,
        isShown,
        refreshCount,
        onRecord,
        NOTIFICATION_SOURCES.reflog
    )
    const allMoves = reflog?.moves ?? null
    const moves = useMemo(
        () => (allMoves === null ? null : listedMoves(allMoves, lostOnly)),
        [allMoves, lostOnly]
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
    if (moves !== null && moves.length > 0) {
        listContent = (
            <ReflogList
                moves={moves}
                selectedId={selected?.id ?? null}
                commitActions={commitActions}
                resetBlockedReason={resetBlockedReason}
                resetLabel={resetLabel}
                onSelect={setPickedId}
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
                branchNames={branchNames}
                remoteBranchNames={remoteBranchNames}
                source={source}
                lostOnly={lostOnly}
                onChooseSource={setPickedSource}
                onChooseLostOnly={setLostOnly}
                onClose={onClose}
            />
            {listContent}
        </>
    )
    const detail = selected && (
        <CommitDetail
            key={selected.move.commit.hash}
            commit={selected.move.commit}
            place={commitDetailPlace}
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
