import { useCallback, useMemo, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { Branch, RepositoryStatus } from '../../../shared/repository-types'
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
    commitActions,
    onRecord,
    onClose
}: ReflogViewProps): React.JSX.Element {
    const { commitDetailPlace } = useSettings().settings
    const [pickedBranchName, setPickedBranchName] = useState<string | null>(null)
    const [lostOnly, setLostOnly] = useState(false)
    const [pickedId, setPickedId] = useState<string | null>(null)

    // A deleted branch has no reflog, so the list goes back to HEAD's.
    const branchName = branches.some((branch) => branch.name === pickedBranchName) ? pickedBranchName : null
    const readReflog = useCallback(() => window.api.readReflog(branchName), [branchName])
    const reflog = useRecordedRead(
        JSON.stringify([branchName]),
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
        branchName !== null && branchName !== status.branchName ? `Switch to ${branchName} first` : null

    let listContent: React.ReactNode = null
    if (moves !== null && moves.length > 0) {
        listContent = (
            <ReflogList
                moves={moves}
                selectedId={selected?.id ?? null}
                commitActions={commitActions}
                resetBlockedReason={resetBlockedReason}
                onSelect={setPickedId}
            />
        )
    } else if (moves !== null) {
        listContent = lostOnly ? (
            <DiffMessage title="No lost commits" message="Nothing here needs getting back." />
        ) : (
            <DiffMessage
                title="The reflog is empty"
                message={`Git hasn't recorded any moves of ${branchName ?? 'HEAD'}.`}
            />
        )
    }

    const list = (
        <>
            <ReflogBar
                branches={branches}
                branchName={branchName}
                lostOnly={lostOnly}
                onChooseBranch={setPickedBranchName}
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
