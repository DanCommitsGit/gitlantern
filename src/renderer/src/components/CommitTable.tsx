import { useEffect, useMemo, useRef, type ReactNode } from 'react'
import type { Commit } from '../../../shared/history-types'
import type { BranchMenu } from '../branch-menu-items'
import { commitMenuItems, type CommitMenuActions } from '../commit-menu-items'
import { graphColumnCount, layoutCommitGraph } from '../commit-graph'
import { graphWidth } from '../graph-drawing'
import { SearchHighlight } from '../search/SearchHighlight'
import { useNow } from '../use-now'
import { CommitRow } from './CommitRow'

const SIDE_MARK_WIDTH = 20

interface CommitTableProps {
    // null until the first page arrives.
    commits: Commit[] | null
    hasMore: boolean
    loadMore(): void
    // null hides the graph. A first-parent log draws a line only to each commit's first parent.
    graph: { isFirstParent: boolean } | null
    search: { query: string; isFocused: boolean }
    // The branches each commit's `side` stands for; null when commits have no side.
    sideNames: { base: string; branch: string } | null
    selectedHash: string | null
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
    search,
    sideNames,
    selectedHash,
    isCompact,
    emptyMessage,
    onSelect,
    branchMenu,
    commitActions
}: CommitTableProps): React.JSX.Element {
    const now = useNow()
    const listRef = useRef<HTMLDivElement>(null)
    const listEndRef = useRef<HTMLLIElement>(null)
    const isFirstParent = graph?.isFirstParent ?? false
    const isGraphShown = graph !== null

    const graphRows = useMemo(() => {
        if (!isGraphShown || commits === null) return null
        return layoutCommitGraph(
            isFirstParent
                ? commits.map(({ hash, parentHashes }) => ({
                      hash,
                      parentHashes: parentHashes.slice(0, 1)
                  }))
                : commits
        )
    }, [isGraphShown, isFirstParent, commits])
    const columnCount = graphRows === null ? 0 : graphColumnCount(graphRows)
    const leadingWidth =
        graphRows !== null ? graphWidth(columnCount) : sideNames !== null ? SIDE_MARK_WIDTH : 8

    useEffect(() => {
        const listEnd = listEndRef.current
        if (listEnd === null) return

        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) loadMore()
            },
            { root: listRef.current, rootMargin: '400px' }
        )
        observer.observe(listEnd)
        return () => observer.disconnect()
    }, [loadMore, hasMore])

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
            {commits?.length === 0 ? (
                emptyMessage
            ) : (
                <div className="list-scroll" ref={listRef}>
                    <SearchHighlight query={search.query} mode="fuzzy" isSearchFocused={search.isFocused}>
                        <ul>
                            {commits?.map((commit, index) => (
                                <CommitRow
                                    key={commit.hash}
                                    commit={commit}
                                    graph={graphRows === null ? null : { row: graphRows[index], columnCount }}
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
                            ))}
                            {hasMore && <li className="h-px" ref={listEndRef} />}
                        </ul>
                    </SearchHighlight>
                </div>
            )}
        </>
    )
}
