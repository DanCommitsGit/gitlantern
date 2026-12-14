import { useVirtualizer } from '@tanstack/react-virtual'
import { useEffect, useEffectEvent, useMemo, useRef, type ReactNode } from 'react'
import type { Commit, CommitRef } from '../../../shared/history-types'
import type { BranchMenu } from '../branch-menu-items'
import type { UncommittedCount } from '../changed-files'
import { commitMenuItems, type CommitMenuActions } from '../commit-menu-items'
import { layoutCommitGraph } from '../commit-graph'
import { hasGraphColorRef } from '../graph-color-refs'
import { graphWidth, laneWidthOf } from '../graph-drawing'
import { SearchHighlight } from '../search/SearchHighlight'
import { useSettings } from '../settings/settings-context'
import { useNow } from '../use-now'
import { CommitGraph, type GraphDot } from './CommitGraph'
import { COMPACT_ROW_HEIGHT, CommitRow, ROW_HEIGHT } from './CommitRow'
import { UncommittedRow } from './UncommittedRow'

const SIDE_MARK_WIDTH = 20

const NO_COLOR_REFS: readonly CommitRef[] = []

// Extra rows drawn above and below the visible ones, so fast scrolling doesn't show blank space.
const OVERSCAN_ROWS = 10

/** The row above the commits for changes not yet committed. */
export interface UncommittedChanges {
    counts: UncommittedCount[]
    // The commit HEAD points to, which the row's line joins.
    headHash: string
    isSelected: boolean
    onSelect(): void
}

interface CommitTableProps {
    // null until the first page arrives.
    commits: Commit[] | null
    hasMore: boolean
    loadMore(): void
    // null hides the graph. A first-parent log draws a line only to each commit's first parent.
    graph: { isFirstParent: boolean } | null
    // The refs where a graph line takes a new color; see graphColorRefsOf.
    colorRefs?: readonly CommitRef[]
    search: { query: string; isFocused: boolean }
    // The branches each commit's `side` stands for; null when commits have no side.
    sideNames: { base: string; branch: string } | null
    selectedHash: string | null
    // null leaves the row out.
    uncommitted?: UncommittedChanges | null
    // Two lines per commit and no column headings, for a narrow log.
    isCompact: boolean
    // Shown in place of the table when there are no commits.
    emptyMessage: ReactNode
    onSelect(commitHash: string): void
    branchMenu: BranchMenu
    commitActions: CommitMenuActions
}

function SideMark({ name, arrow }: { name: string; arrow: string }): React.JSX.Element {
    return (
        <span
            className="flex-none text-center text-ink-2"
            style={{ width: SIDE_MARK_WIDTH }}
            title={`Only in ${name}`}
        >
            <span aria-hidden="true">{arrow}</span>
            <span className="sr-only">Only in {name}</span>
        </span>
    )
}

export function CommitTable({
    commits,
    hasMore,
    loadMore,
    graph,
    colorRefs = NO_COLOR_REFS,
    search,
    sideNames,
    selectedHash,
    uncommitted = null,
    isCompact,
    emptyMessage,
    onSelect,
    branchMenu,
    commitActions
}: CommitTableProps): React.JSX.Element {
    const now = useNow()
    const { graphLineShape, graphSpacing } = useSettings().settings
    const laneWidth = laneWidthOf(graphSpacing)
    const listRef = useRef<HTMLDivElement>(null)
    const isFirstParent = graph?.isFirstParent ?? false
    const isGraphShown = graph !== null

    const uncommittedHeadHash = uncommitted?.headHash ?? null
    // The graph's rows: the uncommitted row, when shown, then one for each commit.
    const firstCommitRow = uncommittedHeadHash === null ? 0 : 1

    const commitGraph = useMemo(() => {
        if (!isGraphShown || commits === null) return null
        // No commit has an empty hash.
        const uncommittedNodes =
            uncommittedHeadHash === null
                ? []
                : [{ hash: '', parentHashes: [uncommittedHeadHash], takesParentColor: true }]
        return layoutCommitGraph([
            ...uncommittedNodes,
            ...commits.map((commit) => ({
                hash: commit.hash,
                parentHashes: isFirstParent ? commit.parentHashes.slice(0, 1) : commit.parentHashes,
                startsColor: hasGraphColorRef(commit, colorRefs)
            }))
        ])
    }, [isGraphShown, isFirstParent, commits, uncommittedHeadHash, colorRefs])
    // Taken from the commits themselves, so a first-parent log still shows merges.
    const graphDots = useMemo(
        (): GraphDot[] => [
            ...(uncommittedHeadHash === null ? [] : [{ isMerge: false, isHead: false, isUncommitted: true }]),
            ...(commits ?? []).map((commit) => ({
                isMerge: commit.parentHashes.length > 1,
                isHead: commit.refs.some((ref) => ref.kind === 'head')
            }))
        ],
        [commits, uncommittedHeadHash]
    )
    const leadingWidth =
        commitGraph !== null ? graphWidth(1, laneWidth) : sideNames !== null ? SIDE_MARK_WIDTH : 8

    const rowHeight = isCompact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT
    const rowCount = firstCommitRow + (commits?.length ?? 0)
    const virtualizer = useVirtualizer({
        count: rowCount,
        getScrollElement: () => listRef.current,
        estimateSize: () => rowHeight,
        overscan: OVERSCAN_ROWS
    })
    const virtualRows = virtualizer.getVirtualItems()
    const lastDrawnRow = virtualRows.length === 0 ? -1 : virtualRows[virtualRows.length - 1].index

    // The row to scroll to for the selected commit, or 0 for the uncommitted row. -1 when the selected commit isn't loaded.
    const selectedCommitIndex = commits?.findIndex((commit) => commit.hash === selectedHash) ?? -1
    const selectedRow = uncommitted?.isSelected
        ? 0
        : selectedCommitIndex < 0
          ? -1
          : firstCommitRow + selectedCommitIndex
    const scrollToSelectedRow = useEffectEvent(() => {
        if (selectedRow >= 0) virtualizer.scrollToIndex(selectedRow)
    })
    const isSelectedRowListed = selectedRow >= 0
    const selectionKey = uncommitted?.isSelected ? null : selectedHash
    useEffect(() => {
        scrollToSelectedRow()
    }, [selectionKey, isSelectedRowListed])

    useEffect(() => {
        if (hasMore && lastDrawnRow >= rowCount - 1) loadMore()
    }, [hasMore, lastDrawnRow, rowCount, loadMore])

    return (
        <>
            {!isCompact && (
                <div className="flex flex-none items-center gap-2 border-b border-line py-1.5 pr-3 pl-1 text-label text-ink-2">
                    <span className="flex-none" style={{ width: leadingWidth }} />
                    <span className="min-w-0 flex-1">Commit</span>
                    <span className="w-30 flex-none">Author</span>
                    <span className="w-22.5 flex-none">Date</span>
                    <span className="w-16 flex-none">SHA</span>
                </div>
            )}
            {commits?.length === 0 && uncommitted === null ? (
                emptyMessage
            ) : (
                <div className="list-scroll" ref={listRef}>
                    <SearchHighlight query={search.query} mode="fuzzy" isSearchFocused={search.isFocused}>
                        <div className="relative">
                            <ul
                                style={{
                                    paddingTop: virtualRows.length === 0 ? 0 : virtualRows[0].start,
                                    paddingBottom:
                                        virtualRows.length === 0
                                            ? 0
                                            : virtualizer.getTotalSize() -
                                              virtualRows[virtualRows.length - 1].end
                                }}
                            >
                                {virtualRows.map(({ index: row }) => {
                                    if (uncommitted !== null && row === 0) {
                                        return (
                                            <UncommittedRow
                                                key="uncommitted"
                                                counts={uncommitted.counts}
                                                graphWidth={
                                                    commitGraph === null
                                                        ? null
                                                        : graphWidth(commitGraph.rows[0].laneCount, laneWidth)
                                                }
                                                isSelected={uncommitted.isSelected}
                                                isCompact={isCompact}
                                                onSelect={uncommitted.onSelect}
                                            />
                                        )
                                    }
                                    const commit = commits?.[row - firstCommitRow]
                                    if (commit === undefined) return null
                                    return (
                                        <CommitRow
                                            key={commit.hash}
                                            commit={commit}
                                            graph={
                                                commitGraph === null
                                                    ? null
                                                    : {
                                                          width: graphWidth(
                                                              commitGraph.rows[row].laneCount,
                                                              laneWidth
                                                          ),
                                                          color: commitGraph.rows[row].color
                                                      }
                                            }
                                            sideMark={
                                                sideNames !== null && commit.side !== undefined ? (
                                                    commit.side === 'base' ? (
                                                        <SideMark name={sideNames.base} arrow="←" />
                                                    ) : (
                                                        <SideMark name={sideNames.branch} arrow="→" />
                                                    )
                                                ) : null
                                            }
                                            isSelected={commit.hash === selectedHash}
                                            isCompact={isCompact}
                                            now={now}
                                            branchMenu={branchMenu}
                                            menuItems={commitMenuItems(commit, commitActions)}
                                            onSelect={() => onSelect(commit.hash)}
                                        />
                                    )
                                })}
                            </ul>
                            {commitGraph !== null && (
                                <CommitGraph
                                    className="absolute top-0 left-1"
                                    graph={commitGraph}
                                    dots={graphDots}
                                    laneWidth={laneWidth}
                                    rowHeight={rowHeight}
                                    lineShape={graphLineShape}
                                />
                            )}
                        </div>
                    </SearchHighlight>
                </div>
            )}
        </>
    )
}
