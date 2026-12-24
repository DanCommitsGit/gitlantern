import { GitBranchPlus, TimerReset, Trash2, Unlink } from 'lucide-react'
import { deleteReflogEntriesAction } from '../../../shared/git-actions'
import { shortRefOf } from '../../../shared/reflog-names'
import type { ReflogSource } from '../../../shared/reflog-types'
import { shortHashOf } from '../../../shared/short-hash'
import { previewAction } from '../command-preview'
import { commitMenuItems, type CommitMenuActions } from '../commit-menu-items'
import { moveTitle, type ListedMove } from '../reflog-text'
import { HighlightedText } from '../search/SearchHighlight'
import { RelativeTime } from './RelativeTime'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { TextTooltip } from './TextTooltip'
import { readMenuBlocks } from '../rewrite-actions'

interface ReflogRowProps {
    listed: ListedMove
    source: ReflogSource
    isSelected: boolean
    now: number
    commitActions: CommitMenuActions
    // Why the current branch can't be reset from this list; null when it can.
    resetBlockedReason: string | null
    resetLabel: string
    onSelect(id: string): void
    onDelete(listed: ListedMove): void
    // The row's place in the virtualized list, and the ref that measures its height.
    index: number
    measure(element: HTMLElement | null): void
}

function deleteItemOf(listed: ListedMove, source: ReflogSource, onDelete: () => void): PopupMenuItem {
    const positions = listed.move.entries.map(({ position }) => position)
    const isNewest = positions.includes(0)
    return {
        label: 'Delete from reflog…',
        icon: Trash2,
        startsGroup: true,
        preview: previewAction(deleteReflogEntriesAction(source, positions), 'Deletes this from the reflog'),
        disabled: isNewest,
        tooltip: isNewest ? "The newest entry can't be deleted" : undefined,
        onSelect: onDelete
    }
}

function menuItemsOf(
    listed: ListedMove,
    actions: CommitMenuActions,
    resetBlockedReason: string | null,
    resetLabel: string
): PopupMenuItem[] {
    return commitMenuItems(listed.move.commit, actions).map((item) => {
        if (item.label !== 'Reset branch to here…') return item
        if (resetBlockedReason !== null) return { ...item, disabled: true, tooltip: resetBlockedReason }
        return { ...item, label: resetLabel }
    })
}

export function ReflogRow({
    listed,
    source,
    isSelected,
    now,
    commitActions,
    resetBlockedReason,
    resetLabel,
    onSelect,
    onDelete,
    index,
    measure
}: ReflogRowProps): React.JSX.Element {
    const { move } = listed
    const title = moveTitle(move)
    const { hash } = move.commit

    const resetButton = (
        <button
            className="button aria-disabled:cursor-not-allowed aria-disabled:text-ink-3"
            type="button"
            aria-disabled={resetBlockedReason !== null}
            onClick={() => resetBlockedReason === null && commitActions.reset(hash)}
        >
            <TimerReset className="size-4 flex-none" aria-hidden="true" />
            <span className="centered-label">{resetLabel}</span>
        </button>
    )

    return (
        <ContextMenu
            onOpen={() => readMenuBlocks(commitActions.rewrite, hash)}
            items={[
                ...menuItemsOf(listed, commitActions, resetBlockedReason, resetLabel),
                deleteItemOf(listed, source, () => onDelete(listed))
            ]}
        >
            <li
                ref={measure}
                data-index={index}
                className="list-row flex-col items-stretch pr-0"
                data-selected={isSelected}
            >
                <button
                    className="list-row-select flex-none items-start py-1.5 pr-3 pl-2"
                    type="button"
                    aria-current={isSelected}
                    onClick={() => onSelect(listed.id)}
                >
                    <span className="flex h-5 w-4 flex-none items-center">
                        {move.isLost && (
                            <TextTooltip text="Not on any branch">
                                <span>
                                    <Unlink
                                        className="size-4 text-lamp"
                                        role="img"
                                        aria-label="Not on any branch"
                                    />
                                </span>
                            </TextTooltip>
                        )}
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col">
                        <span className="line-clamp-2 wrap-anywhere">
                            <HighlightedText text={title} />
                        </span>
                        {move.message !== '' && move.message !== title && (
                            <span className="truncate font-mono text-code text-ink-3">
                                <HighlightedText text={move.message} />
                            </span>
                        )}
                    </span>
                    <span className="flex w-22.5 flex-none flex-col items-end">
                        <RelativeTime
                            className="max-w-full truncate text-small text-ink-2"
                            timestamp={move.time * 1000}
                            now={now}
                        />
                        <TextTooltip text={`${shortRefOf(source)}@{${move.entries[0].position}}`}>
                            <span className="font-mono text-code text-ink-3">
                                <HighlightedText text={shortHashOf(hash)} mode="prefix" />
                            </span>
                        </TextTooltip>
                    </span>
                </button>
                {isSelected && (
                    <div className="flex flex-wrap items-center gap-2 pr-3 pb-2 pl-10">
                        <button
                            className="button"
                            type="button"
                            onClick={() => commitActions.createBranch(hash)}
                        >
                            <GitBranchPlus className="size-4 flex-none" aria-hidden="true" />
                            <span className="centered-label">Create branch here…</span>
                        </button>
                        {hash !== commitActions.headHash &&
                            (resetBlockedReason === null ? (
                                resetButton
                            ) : (
                                <TextTooltip text={resetBlockedReason}>{resetButton}</TextTooltip>
                            ))}
                        {move.isLost && <span className="text-small text-ink-2">Not on any branch</span>}
                    </div>
                )}
            </li>
        </ContextMenu>
    )
}
