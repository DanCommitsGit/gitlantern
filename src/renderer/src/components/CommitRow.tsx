import { useEffect, useRef, type ReactNode } from 'react'
import type { Commit } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import type { BranchMenu } from '../branch-menu-items'
import { commitDateText } from '../date-text'
import { RefLabels } from './RefLabels'
import { RelativeTime } from './RelativeTime'
import { RowMenu, type RowMenuItem } from './RowMenu'
import { HighlightedText } from '../search/SearchHighlight'

export const ROW_HEIGHT = 28
export const COMPACT_ROW_HEIGHT = 44

interface CommitRowProps {
    commit: Commit
    // The graph is drawn over the whole list. `width` is the space left for it and `color` is the commit's line
    // color. null when the graph is hidden.
    graph: { width: number; color: number } | null
    // Shown where the graph would be, when it is hidden.
    sideMark?: ReactNode
    isSelected: boolean
    // Two lines per commit, for a narrow log.
    isCompact: boolean
    now: number
    branchMenu: BranchMenu
    menuItems: RowMenuItem[]
    onSelect(): void
}

export function CommitRow({
    commit,
    graph,
    sideMark,
    isSelected,
    isCompact,
    now,
    branchMenu,
    menuItems,
    onSelect
}: CommitRowProps): React.JSX.Element {
    const height = isCompact ? COMPACT_ROW_HEIGHT : ROW_HEIGHT
    const date = (
        <RelativeTime
            timestamp={Date.parse(commit.authorDate)}
            now={now}
            exactText={commitDateText(commit.authorDate, commit.committerDate)}
        />
    )
    const shortHash = shortHashOf(commit.hash)
    const rowRef = useRef<HTMLLIElement>(null)

    // Scrolls to a commit selected from outside the log, such as from a tag.
    useEffect(() => {
        if (isSelected) rowRef.current?.scrollIntoView({ block: 'nearest' })
    }, [isSelected])

    return (
        <RowMenu items={menuItems}>
            <li ref={rowRef} className="list-row pr-0" style={{ height }} data-selected={isSelected}>
                <button
                    className="list-row-select self-stretch py-0 pr-3 pl-1 whitespace-nowrap"
                    type="button"
                    aria-current={isSelected}
                    onClick={onSelect}
                >
                    {graph ? (
                        <span className="flex-none" style={{ width: graph.width }} />
                    ) : (
                        (sideMark ?? <span className="w-2 flex-none" />)
                    )}
                    {isCompact ? (
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="flex min-w-0 items-center gap-2">
                                <RefLabels
                                    commit={commit}
                                    branchMenu={branchMenu}
                                    lineColor={graph?.color ?? null}
                                />
                                <span className="min-w-0 flex-1 truncate">
                                    <HighlightedText text={commit.subject} />
                                </span>
                            </span>
                            <span className="truncate text-small text-ink-2">
                                <HighlightedText text={commit.authorName} />, {date}{' '}
                                <span className="font-mono text-ink-3">
                                    <HighlightedText text={shortHash} mode="prefix" />
                                </span>
                            </span>
                        </span>
                    ) : (
                        <>
                            <RefLabels
                                commit={commit}
                                branchMenu={branchMenu}
                                lineColor={graph?.color ?? null}
                            />
                            <span className="min-w-0 flex-1 truncate">
                                <HighlightedText text={commit.subject} />
                            </span>
                            <span className="w-30 flex-none truncate text-small text-ink-2">
                                <HighlightedText text={commit.authorName} />
                            </span>
                            <span className="w-22.5 flex-none truncate text-small text-ink-2">{date}</span>
                            <span className="w-16 flex-none font-mono text-code text-ink-3">
                                <HighlightedText text={shortHash} mode="prefix" />
                            </span>
                        </>
                    )}
                </button>
            </li>
        </RowMenu>
    )
}
