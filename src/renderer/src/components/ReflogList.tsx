import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useEffectEvent, useRef } from 'react'
import type { ReflogSource } from '../../../shared/reflog-types'
import type { CommitMenuActions } from '../commit-menu-items'
import type { ListedMove } from '../reflog-text'
import { useNow } from '../use-now'
import { ReflogRow } from './ReflogRow'

// A row with a one-line title and git's message under it. Each row is measured once drawn.
const ESTIMATED_ROW_HEIGHT = 50

interface ReflogListProps {
    moves: readonly ListedMove[]
    source: ReflogSource
    selectedId: string | null
    commitActions: CommitMenuActions
    resetBlockedReason: string | null
    resetLabel: string
    onSelect(id: string): void
    onDelete(listed: ListedMove): void
    // Called when the last row is drawn; null when no more moves can load now.
    onReachEnd: (() => void) | null
}

export function ReflogList({
    moves,
    source,
    selectedId,
    commitActions,
    resetBlockedReason,
    resetLabel,
    onSelect,
    onDelete,
    onReachEnd
}: ReflogListProps): React.JSX.Element {
    const now = useNow()
    const listRef = useRef<HTMLDivElement>(null)
    const virtualizer = useVirtualizer({
        count: moves.length,
        getScrollElement: () => listRef.current,
        estimateSize: () => ESTIMATED_ROW_HEIGHT,
        getItemKey: (index) => moves[index].id,
        overscan: 10
    })
    const virtualRows = virtualizer.getVirtualItems()
    const isLastRowDrawn = virtualRows.at(-1)?.index === moves.length - 1
    const canLoadMore = onReachEnd !== null
    const reachEnd = useEffectEvent(() => onReachEnd?.())
    useEffect(() => {
        if (isLastRowDrawn && canLoadMore) reachEnd()
    }, [isLastRowDrawn, canLoadMore, moves.length])

    return (
        <div className="list-scroll" ref={listRef}>
            <ul
                style={{
                    paddingTop: virtualRows.length === 0 ? 0 : virtualRows[0].start,
                    paddingBottom:
                        virtualRows.length === 0
                            ? 0
                            : virtualizer.getTotalSize() - virtualRows[virtualRows.length - 1].end
                }}
            >
                {virtualRows.map(({ index }) => (
                    <ReflogRow
                        key={moves[index].id}
                        listed={moves[index]}
                        source={source}
                        isSelected={moves[index].id === selectedId}
                        now={now}
                        commitActions={commitActions}
                        resetBlockedReason={resetBlockedReason}
                        resetLabel={resetLabel}
                        onSelect={onSelect}
                        onDelete={onDelete}
                        index={index}
                        measure={virtualizer.measureElement}
                    />
                ))}
            </ul>
        </div>
    )
}
