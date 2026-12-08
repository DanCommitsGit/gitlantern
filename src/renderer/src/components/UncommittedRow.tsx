import { useEffect, useRef } from 'react'
import type { UncommittedCount } from '../changed-files'
import { COMPACT_ROW_HEIGHT, ROW_HEIGHT } from './CommitRow'

interface UncommittedRowProps {
    counts: UncommittedCount[]
    // The space left for the graph, or null when the graph is hidden.
    graphWidth: number | null
    isSelected: boolean
    // Two lines, for a narrow log.
    isCompact: boolean
    onSelect(): void
}

/** The row at the top of the log for changes not yet committed. */
export function UncommittedRow({
    counts,
    graphWidth,
    isSelected,
    isCompact,
    onSelect
}: UncommittedRowProps): React.JSX.Element {
    const rowRef = useRef<HTMLLIElement>(null)

    useEffect(() => {
        if (isSelected) rowRef.current?.scrollIntoView({ block: 'nearest' })
    }, [isSelected])

    const countPills = (
        <span className="flex min-w-0 gap-1">
            {counts.map((count) => (
                <span
                    key={count.text}
                    className={`pill ${count.isConflict ? 'bg-attn-tint text-attn' : 'bg-hover text-ink-2'}`}
                >
                    {count.text}
                </span>
            ))}
        </span>
    )
    const label = <span className="min-w-0 truncate text-ink-2">Uncommitted changes</span>

    return (
        <li
            ref={rowRef}
            className="list-row pr-0"
            style={{ height: isCompact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT }}
            data-selected={isSelected}
        >
            <button
                className="list-row-select self-stretch py-0 pr-3 pl-1 whitespace-nowrap"
                type="button"
                aria-current={isSelected}
                onClick={onSelect}
            >
                <span
                    className={graphWidth === null ? 'w-2 flex-none' : 'flex-none'}
                    style={{ width: graphWidth ?? undefined }}
                />
                <span
                    className={`flex min-w-0 flex-1 ${isCompact ? 'flex-col gap-0.5' : 'items-center gap-2'}`}
                >
                    {label}
                    {countPills}
                </span>
            </button>
        </li>
    )
}
