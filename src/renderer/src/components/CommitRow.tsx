import { memo } from 'react'
import type { Commit } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import type { BranchMenu } from '../branch-menu-items'
import { commitMenuItems, type CommitMenuActions } from '../commit-menu-items'
import { commitDateText } from '../date-text'
import { RefLabels } from './RefLabels'
import { RelativeTime } from './RelativeTime'
import { ContextMenu } from './ContextMenu'
import { SideMark } from './SideMark'
import { HighlightedText } from '../search/SearchHighlight'
import { readMenuBlocks } from '../rewrite-actions'

export const ROW_HEIGHT = 28
export const COMPACT_ROW_HEIGHT = 44

interface CommitRowProps {
    commit: Commit
    // The graph is drawn by CommitTable over all rows. This is the width this row reserves for it, null when the graph is hidden.
    graphWidth: number | null
    // The commit's line color, null when the graph is hidden.
    graphColor: number | null
    // Names of the two compared branches, for the side mark. Shown in place of the graph when the graph is hidden.
    sideNames: { base: string; branch: string } | null
    isSelected: boolean
    // Two lines per commit, for a narrow log.
    isCompact: boolean
    now: number
    branchMenu: BranchMenu
    commitActions: CommitMenuActions
    onSelect(commitHash: string): void
}

// Memoized so scrolling the list redraws only the rows that come into view.
export const CommitRow = memo(function CommitRow({
    commit,
    graphWidth,
    graphColor,
    sideNames,
    isSelected,
    isCompact,
    now,
    branchMenu,
    commitActions,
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
    const sideMark =
        sideNames !== null && commit.side !== undefined ? (
            commit.side === 'base' ? (
                <SideMark name={sideNames.base} arrow="←" />
            ) : (
                <SideMark name={sideNames.branch} arrow="→" />
            )
        ) : null

    return (
        <ContextMenu
            items={commitMenuItems(commit, commitActions)}
            onOpen={() => readMenuBlocks(commitActions.rewrite, commit.hash)}
        >
            <li className="list-row pr-0" style={{ height }} data-selected={isSelected}>
                <button
                    className="list-row-select self-stretch py-0 pr-3 pl-1 whitespace-nowrap"
                    type="button"
                    aria-current={isSelected}
                    onClick={() => onSelect(commit.hash)}
                >
                    {graphWidth !== null ? (
                        <span className="flex-none" style={{ width: graphWidth }} />
                    ) : (
                        (sideMark ?? <span className="w-2 flex-none" />)
                    )}
                    {isCompact ? (
                        <span className="flex min-w-0 flex-1 flex-col">
                            <span className="flex min-w-0 items-center gap-2">
                                <RefLabels commit={commit} branchMenu={branchMenu} lineColor={graphColor} />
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
                            <RefLabels commit={commit} branchMenu={branchMenu} lineColor={graphColor} />
                            <span className="centered-label flex-1">
                                <HighlightedText text={commit.subject} />
                            </span>
                            <span className="centered-label w-30 flex-none text-small text-ink-2">
                                <HighlightedText text={commit.authorName} />
                            </span>
                            <span className="centered-label w-22.5 flex-none text-small text-ink-2">
                                {date}
                            </span>
                            <span className="centered-label w-16 flex-none font-mono text-code text-ink-3">
                                <HighlightedText text={shortHash} mode="prefix" />
                            </span>
                        </>
                    )}
                </button>
            </li>
        </ContextMenu>
    )
})
