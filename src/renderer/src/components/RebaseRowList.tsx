import { Accessibility } from '@dnd-kit/dom'
import { DragDropProvider } from '@dnd-kit/react'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual'
import { useEffectEvent, useLayoutEffect, useRef, type RefObject } from 'react'
import { oneLineSummary } from '../../../shared/commit-message'
import type { RebaseAction } from '../../../shared/rebase-list'
import type { BranchMenu } from '../branch-menu-items'
import type { PickModifiers } from '../list-picking'
import { foldedMessages, foldTargets, messageOf } from '../rebase-list-request'
import type { RebaseListState } from '../rebase-list-state'
import { MOVE_INSTRUCTIONS } from '../rebase-list-text'
import { useRebaseDrag } from '../use-rebase-drag'
import { useRebaseKeys } from '../use-rebase-keys'
import { COMPACT_ROW_HEIGHT, ROW_HEIGHT } from './CommitRow'
import { RebaseRow } from './RebaseRow'

// Extra rows drawn above and below the visible ones, so fast scrolling doesn't show blank space.
const OVERSCAN_ROWS = 10

const OLDER_BUTTON_HEIGHT = 44

/** A request to focus a row. Each is a new object, so asking for the same row again focuses it again. */
export interface RowFocus {
    commitHash: string
}

interface RebaseRowListProps {
    state: RebaseListState
    isNewestFirst: boolean
    isCompact: boolean
    isLocked: boolean
    branchMenu: BranchMenu
    focus: RowFocus | null
    isDraggingRef: RefObject<boolean>
    menuFinalFocus(): HTMLElement | boolean
    onClick(commitHash: string, modifiers: PickModifiers, shownOrder: string[]): void
    onFocusRow(commitHash: string): void
    onSetAction(commitHashes: string[], action: RebaseAction, source: 'menu' | 'key'): void
    onStep(direction: 'up' | 'down', focusedHash: string): void
    // `shownGap` is the row in the shown order that the moved rows land before.
    onDrop(commitHashes: string[], shownGap: number): void
    onShowOlder(): void
}

/** The rows of the rebase list, which can hold hundreds of them. */
export function RebaseRowList({
    state,
    isNewestFirst,
    isCompact,
    isLocked,
    branchMenu,
    focus,
    isDraggingRef,
    menuFinalFocus,
    onClick,
    onFocusRow,
    onSetAction,
    onStep,
    onDrop,
    onShowOlder
}: RebaseRowListProps): React.JSX.Element {
    const lines = isNewestFirst ? [...state.lines].reverse() : state.lines
    const rows = lines.map((line) => ({ commitHash: line.commitHash, isMerge: line.kind === 'merge' }))
    const shownOrder = rows.map((row) => row.commitHash)
    const commits = new Map(state.list.rows.map((row) => [row.hash, row]))
    const targets = foldTargets(state.lines)
    const resultingMessages = foldedMessages(state)
    const picked = state.picked.items
    const rowHeight = isCompact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT
    const olderButtonAbove = !isNewestFirst && state.list.hasOlder ? OLDER_BUTTON_HEIGHT : 0

    const scrollRef = useRef<HTMLDivElement>(null)
    const rowsRef = useRef<HTMLUListElement>(null)
    const drag = useRebaseDrag({ rows, picked, rowHeight, isDraggingRef, rowsRef, onDrop })

    // Rows that must stay drawn when scrolled away: the focused one, and the one being dragged.
    const keptIndexes = [state.shownHash, focus?.commitHash, drag.sourceHash]
        .map((hash) => shownOrder.indexOf(hash ?? ''))
        .filter((index) => index >= 0)
    const virtualizer = useVirtualizer({
        count: rows.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => rowHeight,
        getItemKey: (index) => shownOrder[index],
        overscan: OVERSCAN_ROWS,
        scrollMargin: olderButtonAbove,
        rangeExtractor: (range) =>
            [...new Set([...defaultRangeExtractor(range), ...keptIndexes])].sort((a, b) => a - b)
    })
    // The virtualizer keeps a row's measured height until told otherwise.
    useLayoutEffect(() => virtualizer.measure(), [virtualizer, rowHeight])

    // The row still to be focused. It stays set until the virtualizer has drawn the row.
    const pendingFocusRef = useRef<string | null>(null)
    const scrollToRow = useEffectEvent(({ commitHash }: RowFocus) => {
        const index = shownOrder.indexOf(commitHash)
        if (index < 0) return
        virtualizer.scrollToIndex(index)
        pendingFocusRef.current = commitHash
    })
    useLayoutEffect(() => {
        if (focus !== null) scrollToRow(focus)
    }, [focus])
    useLayoutEffect(() => {
        if (pendingFocusRef.current === null) return
        const row = rowsRef.current?.querySelector<HTMLElement>(
            `[data-rebase-row="${pendingFocusRef.current}"]`
        )
        if (!row) return
        row.focus({ preventScroll: true })
        pendingFocusRef.current = null
    })

    const onKeyDown = useRebaseKeys({
        rows,
        picked,
        onSelect: (commitHash) => {
            onClick(commitHash, { toggle: false, range: false }, shownOrder)
            onFocusRow(commitHash)
        },
        onExtend: (commitHash) => {
            onClick(commitHash, { toggle: false, range: true }, shownOrder)
            onFocusRow(commitHash)
        },
        onSetAction: (commitHashes, action) => !isLocked && onSetAction(commitHashes, action, 'key'),
        onStep: (direction, focusedHash) => !isLocked && onStep(direction, focusedHash)
    })

    const olderButton = state.list.hasOlder && (
        <div className="flex items-center px-3" style={{ height: OLDER_BUTTON_HEIGHT }}>
            <button className="button" type="button" disabled={isLocked} onClick={onShowOlder}>
                Show older commits
            </button>
        </div>
    )

    return (
        <DragDropProvider
            plugins={(defaults) => [
                ...defaults,
                Accessibility.configure({
                    screenReaderInstructions: { draggable: MOVE_INSTRUCTIONS },
                    // The list announces moves itself, for keys and dragging alike.
                    announcements: { dragstart: () => undefined, dragend: () => undefined }
                })
            ]}
            onDragStart={drag.onDragStart}
            onDragMove={drag.onDragMove}
            onDragEnd={drag.onDragEnd}
        >
            <div className="list-scroll" ref={scrollRef} onScroll={drag.onScroll}>
                {!isNewestFirst && olderButton}
                <ul
                    className="relative"
                    style={{ height: virtualizer.getTotalSize() }}
                    ref={rowsRef}
                    aria-label="Commits to rebase"
                    onKeyDown={onKeyDown}
                >
                    {virtualizer.getVirtualItems().map(({ index, start }) => {
                        const line = lines[index]
                        const row = commits.get(line.commitHash)!
                        const action = line.kind === 'merge' ? null : line.action
                        const targetHash = targets.get(row.hash)
                        const message =
                            resultingMessages.get(row.hash) ??
                            (action === 'reword' ? messageOf(state, row.hash) : row.message)
                        return (
                            <RebaseRow
                                key={row.hash}
                                row={row}
                                action={action}
                                summary={oneLineSummary(message.summary)}
                                into={
                                    targetHash === undefined
                                        ? null
                                        : {
                                              commitHash: targetHash,
                                              arrow: shownOrder.indexOf(targetHash) > index ? '↓' : '↑'
                                          }
                                }
                                isSelected={
                                    picked.has(row.hash) || (row.isMerge && state.shownHash === row.hash)
                                }
                                isMoving={drag.movingHashes.has(row.hash)}
                                dropLine={
                                    drag.gap === index
                                        ? 'above'
                                        : drag.gap === rows.length && index === rows.length - 1
                                          ? 'below'
                                          : null
                                }
                                isCompact={isCompact}
                                isLocked={isLocked}
                                top={start - olderButtonAbove}
                                height={rowHeight}
                                branchMenu={branchMenu}
                                menuFinalFocus={menuFinalFocus}
                                onClick={(event) =>
                                    onClick(
                                        row.hash,
                                        { toggle: event.ctrlKey || event.metaKey, range: event.shiftKey },
                                        shownOrder
                                    )
                                }
                                onChooseAction={(chosen) =>
                                    onSetAction(
                                        picked.has(row.hash) ? [...picked] : [row.hash],
                                        chosen,
                                        'menu'
                                    )
                                }
                            />
                        )
                    })}
                </ul>
                {isNewestFirst && olderButton}
            </div>
        </DragDropProvider>
    )
}
