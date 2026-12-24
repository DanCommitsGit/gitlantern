import { Accessibility } from '@dnd-kit/dom'
import { DragDropProvider } from '@dnd-kit/react'
import { defaultRangeExtractor, useVirtualizer } from '@tanstack/react-virtual'
import {
    useCallback,
    useEffectEvent,
    useLayoutEffect,
    useRef,
    useState,
    type ReactNode,
    type Ref,
    type RefObject
} from 'react'
import { oneLineSummary } from '../../../shared/commit-message'
import type { RebaseAction, RebaseListRow } from '../../../shared/rebase-list'
import type { BranchMenu } from '../branch-menu-items'
import type { ListEditState } from '../list-edit-state'
import type { ListLine } from '../rebase-list-lines'
import type { PickModifiers } from '../list-picking'
import { foldedMessages, foldTargets, messageOf } from '../rebase-list-request'
import { MOVE_INSTRUCTIONS, STOPPED_HERE_TEXT } from '../rebase-list-text'
import { useRebaseDrag } from '../use-rebase-drag'
import { useRebaseKeys } from '../use-rebase-keys'
import { COMPACT_ROW_HEIGHT, ROW_HEIGHT } from './CommitRow'
import { RebaseCommandRow } from './RebaseCommandRow'
import { RebaseRow } from './RebaseRow'

// Extra rows drawn above and below the visible ones, so fast scrolling doesn't show blank space.
const OVERSCAN_ROWS = 10

/** A request to focus a row. Each is a new object, so asking for the same row again focuses it again. */
export interface RowFocus {
    commitHash: string
}

export interface RebaseRowListProps {
    state: ListEditState
    // The rows shown, oldest first: the list's lines, with any commands added to them.
    rows: readonly ListLine[]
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
    onRemoveCommand(id: string): void
    // Offers running a command after a commit. Left out where commands can't be added.
    onRunAfter?(commitHash: string): void
    // `shownGap` is the row in the shown order that the moved rows land before.
    onDrop(commitHashes: string[], shownGap: number): void
    // The row at the old end of the list, which may render nothing.
    olderRow?(ref: Ref<HTMLDivElement>): ReactNode
    // What a row says at its right end, or null.
    noteOf?(row: RebaseListRow): string | null
}

/** The rows of the rebase list, which can hold hundreds of them. */
export function RebaseRowList({
    state,
    rows,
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
    onRemoveCommand,
    onRunAfter,
    onDrop,
    olderRow: renderOlderRow,
    noteOf
}: RebaseRowListProps): React.JSX.Element {
    const lines = isNewestFirst ? [...rows].reverse() : rows
    const shownOrder = lines.map((line) => line.commitHash)
    const targets = foldTargets(state.lines)
    const resultingMessages = foldedMessages(state)
    const picked = state.picked.items
    const rowHeight = isCompact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT
    const [olderRowHeight, setOlderRowHeight] = useState(0)
    const measureOlderRow = useCallback((element: HTMLDivElement) => {
        const observer = new ResizeObserver(() => setOlderRowHeight(element.offsetHeight))
        observer.observe(element)
        return () => {
            observer.disconnect()
            setOlderRowHeight(0)
        }
    }, [])
    const olderRowAbove = isNewestFirst ? 0 : olderRowHeight

    const scrollRef = useRef<HTMLDivElement>(null)
    const rowsRef = useRef<HTMLUListElement>(null)
    const drag = useRebaseDrag({ rows: lines, picked, rowHeight, isDraggingRef, rowsRef, onDrop })

    // Rows that must stay drawn when scrolled away: the focused one, and the one being dragged.
    const keptIndexes = [state.shownHash, focus?.commitHash, drag.sourceHash]
        .map((hash) => shownOrder.indexOf(hash ?? ''))
        .filter((index) => index >= 0)
    const virtualizer = useVirtualizer({
        count: lines.length,
        getScrollElement: () => scrollRef.current,
        estimateSize: () => rowHeight,
        getItemKey: (index) => shownOrder[index],
        overscan: OVERSCAN_ROWS,
        scrollMargin: olderRowAbove,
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
        rows: lines,
        picked,
        selectedHash: state.shownHash,
        onRemoveCommand: (id) => !isLocked && onRemoveCommand(id),
        onRunAfter: isLocked ? undefined : onRunAfter,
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

    const olderRow = renderOlderRow?.(measureOlderRow)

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
                {!isNewestFirst && olderRow}
                <ul
                    className="relative"
                    style={{ height: virtualizer.getTotalSize() }}
                    ref={rowsRef}
                    aria-label="Commits to rebase"
                    onKeyDown={onKeyDown}
                >
                    {virtualizer.getVirtualItems().map(({ index, start }) => {
                        const line = lines[index]
                        const dropLine =
                            drag.gap === index
                                ? 'above'
                                : drag.gap === lines.length && index === lines.length - 1
                                  ? 'below'
                                  : null
                        if (line.kind === 'command') {
                            return (
                                <RebaseCommandRow
                                    key={line.commitHash}
                                    line={line}
                                    isSelected={state.shownHash === line.commitHash}
                                    isMoving={drag.movingHashes.has(line.commitHash)}
                                    isLocked={isLocked}
                                    onClick={() =>
                                        onClick(line.commitHash, { toggle: false, range: false }, shownOrder)
                                    }
                                    onRemove={() => onRemoveCommand(line.commitHash)}
                                    dropLine={dropLine}
                                    top={start - olderRowAbove}
                                    height={rowHeight}
                                />
                            )
                        }
                        const row = state.knownRows.get(line.commitHash)!
                        const action = line.kind === 'commit' ? line.action : null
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
                                isStopped={line.kind === 'stopped'}
                                isSelected={
                                    picked.has(row.hash) ||
                                    (line.kind !== 'commit' && state.shownHash === row.hash)
                                }
                                isMoving={drag.movingHashes.has(row.hash)}
                                dropLine={dropLine}
                                isCompact={isCompact}
                                isLocked={isLocked}
                                top={start - olderRowAbove}
                                height={rowHeight}
                                note={line.kind === 'stopped' ? STOPPED_HERE_TEXT : (noteOf?.(row) ?? null)}
                                branchMenu={branchMenu}
                                menuFinalFocus={menuFinalFocus}
                                onRunAfter={
                                    onRunAfter && row.leftOut === null && line.kind !== 'stopped'
                                        ? () => onRunAfter(row.hash)
                                        : undefined
                                }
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
                {isNewestFirst && olderRow}
            </div>
        </DragDropProvider>
    )
}
