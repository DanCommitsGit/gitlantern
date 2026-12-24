import { memo, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { BlameCommit, BlameLine, FileBlame } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import { formatDateTime } from '../date-text'
import type { BlameTarget } from '../file-history'
import type { CodeToken } from '../shiki-tokens'
import { formatDateAgo } from '../time-ago'
import { useCodeTokens } from '../use-code-tokens'
import { useNow } from '../use-now'
import { DiffMessage } from './DiffMessage'
import { FilePath } from './FilePath'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { TextTooltip } from './TextTooltip'
import { readMenuBlocks, RewriteContext } from '../rewrite-actions'

const LARGE_BLAME_LINE_COUNT = 5000

const LINE_CLASS = 'grid grid-cols-[48px_minmax(0,1fr)]'

const TOKEN_CLASS = 'text-(color:--shiki-light) dark:text-(color:--shiki-dark)'

const NOT_COMMITTED = 'Not committed yet'

interface BlameViewProps {
    // null when the file has no version to blame.
    target: BlameTarget | null
    // null while the blame is read.
    blame: FileBlame | null
    // The selected row of the history, whose lines are tinted: a commit hash, null for the uncommitted changes, or
    // undefined for none.
    highlightedHash: string | null | undefined
    // The right-click menu of a commit's label; none when empty.
    menuItemsOf(commitHash: string): PopupMenuItem[]
    // Called with the commit a label names, or null for lines not committed yet.
    onPickCommit(commitHash: string | null): void
}

function targetNote(target: BlameTarget): string | null {
    if (target.kind === 'working-tree') return null
    const shortHash = shortHashOf(target.commitHash)
    return target.fromParent ? `Just before ${shortHash}` : `As of ${shortHash}`
}

function tooltipOf(commit: BlameCommit | undefined): string {
    if (commit === undefined) return NOT_COMMITTED
    const date = formatDateTime(Date.parse(commit.authorDate))
    return `${commit.summary}\n${commit.authorName}, ${date}\n${commit.hash}`
}

interface BlameLabelProps {
    commitHash: string | null
    commit: BlameCommit | undefined
    now: number
    menuItems: PopupMenuItem[]
    onPick(): void
}

function BlameLabel({ commitHash, commit, now, menuItems, onPick }: BlameLabelProps): React.JSX.Element {
    const rewriteActions = useContext(RewriteContext)
    const label = (
        <button
            className="flex min-w-0 cursor-pointer items-center gap-2 rounded-sm px-2 text-left text-small text-ink-2 hover:bg-hover"
            type="button"
            onClick={onPick}
        >
            {commitHash === null || commit === undefined ? (
                <span className="truncate italic">{NOT_COMMITTED}</span>
            ) : (
                <>
                    <span className="flex-none font-mono text-code text-ink-3">
                        {shortHashOf(commitHash)}
                    </span>
                    <span className="min-w-0 flex-1 truncate">{commit.authorName}</span>
                    <span className="flex-none text-ink-3">
                        {formatDateAgo(Date.parse(commit.authorDate), now)}
                    </span>
                </>
            )}
        </button>
    )
    const withTooltip = <TextTooltip text={tooltipOf(commit)}>{label}</TextTooltip>
    if (menuItems.length === 0) return withTooltip
    return (
        <ContextMenu
            items={menuItems}
            onOpen={() => commitHash !== null && readMenuBlocks(rewriteActions, commitHash)}
        >
            {withTooltip}
        </ContextMenu>
    )
}

function CodeLine({ text, tokens }: { text: string; tokens: CodeToken[] | undefined }): React.JSX.Element {
    return (
        <span className="diff-code pr-3">
            {tokens === undefined
                ? text
                : tokens.map((token) => (
                      <span key={token.offset} className={TOKEN_CLASS} style={token.style}>
                          {token.text}
                      </span>
                  ))}
        </span>
    )
}

interface BlameLinesProps {
    lines: BlameLine[]
    commits: Record<string, BlameCommit>
    tokens: CodeToken[][] | null
    highlightedHash: string | null | undefined
    menuItemsOf(commitHash: string): PopupMenuItem[]
    onPickCommit(commitHash: string | null): void
}

// Lines next to each other that one commit last changed.
interface BlameRun {
    commitHash: string | null
    firstIndex: number
    lines: BlameLine[]
}

function runsOf(lines: BlameLine[]): BlameRun[] {
    const runs: BlameRun[] = []
    lines.forEach((line, index) => {
        const run = runs.at(-1)
        if (run !== undefined && run.commitHash === line.commitHash) run.lines.push(line)
        else runs.push({ commitHash: line.commitHash, firstIndex: index, lines: [line] })
    })
    return runs
}

// Each run names its commit once, and the name stays at the top while the run scrolls past.
const BlameLines = memo(function BlameLines({
    lines,
    commits,
    tokens,
    highlightedHash,
    menuItemsOf,
    onPickCommit
}: BlameLinesProps): React.JSX.Element {
    const now = useNow()
    const runs = useMemo(() => runsOf(lines), [lines])
    return (
        <div className="w-fit min-w-full font-mono text-code leading-5">
            {runs.map(({ commitHash, firstIndex, lines: runLines }) => {
                const isHighlighted = highlightedHash !== undefined && commitHash === highlightedHash
                return (
                    <div
                        key={firstIndex}
                        className={`flex ${firstIndex > 0 ? 'border-t border-line' : ''} ${isHighlighted ? 'bg-lamp-tint' : ''}`}
                        data-highlighted={isHighlighted || undefined}
                    >
                        <div className="w-60 flex-none font-sans">
                            <div className="sticky top-0 flex h-5">
                                <BlameLabel
                                    commitHash={commitHash}
                                    commit={commitHash === null ? undefined : commits[commitHash]}
                                    now={now}
                                    menuItems={commitHash === null ? [] : menuItemsOf(commitHash)}
                                    onPick={() => onPickCommit(commitHash)}
                                />
                            </div>
                        </div>
                        <div className="flex-1">
                            {runLines.map((line, offset) => (
                                <div key={offset} className={LINE_CLASS}>
                                    <span className="pr-2 text-right text-ink-3 select-none">
                                        {firstIndex + offset + 1}
                                    </span>
                                    <CodeLine text={line.text} tokens={tokens?.[firstIndex + offset]} />
                                </div>
                            ))}
                        </div>
                    </div>
                )
            })}
        </div>
    )
})

function BlameContent({
    blame,
    path,
    highlightedHash,
    menuItemsOf,
    onPickCommit
}: Omit<BlameViewProps, 'target' | 'blame'> & { blame: FileBlame; path: string }): React.JSX.Element {
    const [isLargeShown, setIsLargeShown] = useState(false)
    const scrollRef = useRef<HTMLDivElement>(null)
    const lines = blame.kind === 'text' ? blame.lines : null
    const isTooLarge = lines !== null && lines.length > LARGE_BLAME_LINE_COUNT && !isLargeShown
    const codeLines = useMemo(
        () => (lines === null || isTooLarge ? null : lines.map((line) => line.text)),
        [lines, isTooLarge]
    )
    const tokens = useCodeTokens(path, codeLines)

    // Brings the selected commit's first line into view.
    useEffect(() => {
        scrollRef.current?.querySelector('[data-highlighted]')?.scrollIntoView({ block: 'nearest' })
    }, [highlightedHash, codeLines])

    if (blame.kind === 'binary') {
        return (
            <DiffMessage
                title="Binary file"
                message="Git can't show who changed the lines of a binary file."
            />
        )
    }
    if (blame.lines.length === 0) return <DiffMessage title="Empty file" message="This file has no lines." />
    if (isTooLarge) {
        return (
            <DiffMessage
                title={`Large file: ${blame.lines.length.toLocaleString()} lines`}
                message="Not shown until you ask, to keep the app responsive."
            >
                <button className="button self-start" type="button" onClick={() => setIsLargeShown(true)}>
                    Show anyway
                </button>
            </DiffMessage>
        )
    }
    return (
        <div className="list-scroll" ref={scrollRef}>
            <BlameLines
                lines={blame.lines}
                commits={blame.commits}
                tokens={tokens}
                highlightedHash={highlightedHash}
                menuItemsOf={menuItemsOf}
                onPickCommit={onPickCommit}
            />
        </div>
    )
}

/** Which commit last changed each line of a file, beside the line. */
export function BlameView({ target, blame, ...contentProps }: BlameViewProps): React.JSX.Element {
    if (target === null) {
        return (
            <section className="pane min-w-0 flex-1">
                <DiffMessage title="Nothing to blame" message="This file isn't on disk or in any commit." />
            </section>
        )
    }
    const note = targetNote(target)
    return (
        <section className="pane min-w-0 flex-1">
            <div className="pane-head">
                <FilePath path={target.path} className="font-mono text-code" />
                {note !== null && <span className="flex-none text-small text-ink-2">{note}</span>}
            </div>
            {blame !== null && (
                <BlameContent
                    key={JSON.stringify(target)}
                    blame={blame}
                    path={target.path}
                    {...contentProps}
                />
            )}
        </section>
    )
}
