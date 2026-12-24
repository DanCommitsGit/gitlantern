import { memo, useEffect, useMemo, useRef } from 'react'
import type { PatchOperation } from '../../../shared/git-actions'
import type { DiffHunk, DiffLine, FileSource } from '../../../shared/repository-types'
import type { DiffViewMode } from '../../../shared/settings'
import { alignDiff } from '../diff-alignment'
import type { DiffPiece, LineRange } from '../diff-context'
import { withEndOfFileLine } from '../diff-rows'
import { fileSourcePreview } from '../diff-view-mode'
import { isLinePicked, pickedLineIndexes } from '../hunk-picking'
import { useHunkPick } from '../use-hunk-pick'
import { ContextExpander } from './ContextExpander'
import { HunkLines, SPLIT_SUBGRID, type LinePicking } from './DiffLines'
import { HunkButtons } from './HunkButtons'
import { SplitPanes, type Side } from './SplitPanes'

/** What the hunk buttons can do with this diff. The first operation is the one Space runs. */
export interface HunkActions {
    operations: PatchOperation[]
    // pickedLineIndexes index into hunk.lines, or are null for the whole hunk.
    onApply(operation: PatchOperation, hunk: DiffHunk, pickedLineIndexes: number[] | null): void
}

// Two equal columns; rows that aren't side by side span both.
const SPLIT_COLUMNS = 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] *:col-span-2'

// Hunk headers and hidden-line bars stay at the visible left edge, as wide as the scrolling area, while lines scroll sideways.
const PINNED_BAR_CLASS = 'sticky left-0 w-[100cqw]'

const LINES_CLASS = 'font-mono text-code leading-5'

const KEY_STEPS: Record<string, 1 | -1> = { ArrowDown: 1, ArrowUp: -1 }

interface DiffHunksProps {
    hunks: DiffHunk[]
    reachesEndOfFile: boolean
    mode: DiffViewMode
    // null for a diff that can't be changed from here, such as a commit's.
    hunkActions: HunkActions | null
    // Why the hunk buttons and line picking are off, or null when they work.
    blockedReason: string | null
    // The hunks in order with the unchanged lines between them, shown or hidden.
    pieces: DiffPiece[]
    // Where the unchanged lines are read from.
    newSource: FileSource | null
    // Long lines wrap at the pane's edge instead of scrolling sideways.
    wrapLines: boolean
    onReveal(range: LineRange): void
}

// Memoized so a hover redraw skips building every line again.
export const DiffHunks = memo(function DiffHunks({
    hunks,
    reachesEndOfFile,
    mode,
    hunkActions,
    blockedReason,
    pieces,
    newSource,
    wrapLines,
    onReveal
}: DiffHunksProps): React.JSX.Element {
    const scrollRef = useRef<HTMLDivElement>(null)
    // Without wrapping, each side of Split scrolls in its own pane.
    const hasSplitPanes = mode === 'split' && !wrapLines
    // True when the keyboard made the pick, so it scrolls into view once drawn.
    const isPickedByKeyboard = useRef(false)
    const shownHunks = reachesEndOfFile ? withEndOfFileLine(hunks) : hunks
    const alignedHunks = alignDiff(shownHunks)
    const picking = useHunkPick(hunks, alignedHunks)
    const { pick } = picking
    const alignedContext = useMemo(
        () =>
            new Map(
                pieces.flatMap((piece) =>
                    piece.kind === 'context'
                        ? [[piece, alignDiff([{ header: '', lines: piece.lines }])[0]]]
                        : []
                )
            ),
        [pieces]
    )
    const revealPreview = fileSourcePreview(
        newSource,
        "Reads the file's new version to show more unchanged lines."
    )

    useEffect(() => {
        if (!isPickedByKeyboard.current || pick === null) return
        isPickedByKeyboard.current = false
        const selector =
            pick.lines === null
                ? `[data-hunk="${pick.hunkIndex}"]`
                : `[data-pick-line="${pick.hunkIndex}-${pick.lines.focus}"]`
        scrollRef.current?.querySelector(selector)?.scrollIntoView({ block: 'nearest' })
    }, [pick])

    function apply(operation: PatchOperation, hunkIndex: number): void {
        const isThisHunk = pick?.hunkIndex === hunkIndex
        hunkActions?.onApply(operation, hunks[hunkIndex], isThisHunk ? pickedLineIndexes(pick) : null)
    }

    function linePickingOf(hunkIndex: number): LinePicking | null {
        if (hunkActions === null || mode === 'words' || blockedReason !== null) return null
        // The drawn lines are these objects, which the alignment cache can keep from an earlier read of the diff.
        const indexes = new Map(alignedHunks[hunkIndex].lines.map((line, index) => [line, index]))
        const indexOf = (line: DiffLine): number => indexes.get(line) ?? -1
        return {
            isPicked: (line) => isLinePicked(hunks, pick, hunkIndex, indexOf(line)),
            start: (line, gesture) => picking.startLinePick(hunkIndex, indexOf(line), gesture),
            dragOver: (line) => picking.dragOverLine(hunkIndex, indexOf(line)),
            keyOf: (line) => `${hunkIndex}-${indexOf(line)}`
        }
    }

    function handleKeyDown(event: React.KeyboardEvent): void {
        // Keys pressed on a hunk button act on the button.
        if (hunkActions === null || event.target !== event.currentTarget) return
        const step = KEY_STEPS[event.key]
        if (step !== undefined && !event.altKey && !event.ctrlKey && !event.metaKey) {
            event.preventDefault()
            isPickedByKeyboard.current = true
            if (event.shiftKey && mode !== 'words') picking.extendPick(step)
            else picking.pickNextHunk(step)
        } else if (event.key === ' ' && pick !== null && blockedReason === null) {
            event.preventDefault()
            apply(hunkActions.operations[0], pick.hunkIndex)
        }
    }

    // side is the Split side a pane draws, or null to draw everything in one list (Unified, Words, wrapped Split).
    function piecesOf(side: Side | null): React.JSX.Element[] {
        return pieces.flatMap((piece) => {
            if (piece.kind === 'context') {
                const aligned = alignedContext.get(piece)
                if (aligned === undefined) return []
                return (
                    <HunkLines
                        key={`lines ${piece.lines[0].newLineNumber}`}
                        hunk={aligned}
                        mode={mode}
                        picking={null}
                        side={side}
                    />
                )
            }
            if (piece.kind === 'gap') {
                const key = `gap ${piece.gap.range.first}`
                // The new side keeps an empty bar of the same height so the rows stay level.
                if (side === 'new')
                    return <div key={key} className="min-h-7 border-y border-line bg-sunken" />
                return (
                    <div key={key} className={PINNED_BAR_CLASS}>
                        <ContextExpander gap={piece.gap} preview={revealPreview} onReveal={onReveal} />
                    </div>
                )
            }
            const index = piece.hunkIndex
            const hunk = shownHunks[index]
            const isPicked = pick?.hunkIndex === index
            const lineCount = isPicked ? (pickedLineIndexes(pick)?.length ?? null) : null
            return (
                <div
                    key={hunk.header}
                    className={`group ${mode === 'split' && side === null ? SPLIT_SUBGRID : ''}`}
                    data-hunk={index}
                >
                    <div
                        className={`${PINNED_BAR_CLASS} flex min-h-7.5 items-center gap-3 border-y border-line bg-sunken px-3 py-0.5 font-mono text-small leading-[1.4] text-ink-3`}
                    >
                        <span className="min-w-0 flex-1 overflow-hidden text-ellipsis whitespace-pre">
                            {hunk.header}
                        </span>
                        {hunkActions !== null && side !== 'old' && (
                            <HunkButtons
                                operations={hunkActions.operations}
                                lineCount={lineCount}
                                isPicked={isPicked}
                                blockedReason={blockedReason}
                                onApply={(operation) => apply(operation, index)}
                            />
                        )}
                    </div>
                    <HunkLines
                        hunk={alignedHunks[index]}
                        mode={mode}
                        picking={linePickingOf(index)}
                        side={side}
                    />
                </div>
            )
        })
    }

    return (
        <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-auto"
            tabIndex={hunkActions === null ? undefined : 0}
            onKeyDown={handleKeyDown}
        >
            {hasSplitPanes ? (
                <SplitPanes linesClassName={LINES_CLASS} old={piecesOf('old')} new={piecesOf('new')} />
            ) : (
                // The container's width is the visible area without the scrollbar, which is what the pinned bars' 100cqw measures.
                <div className="@container">
                    <div
                        className={`${LINES_CLASS} ${wrapLines ? 'diff-wraps w-full' : 'w-fit min-w-full'} ${mode === 'split' ? SPLIT_COLUMNS : ''}`}
                    >
                        {piecesOf(null)}
                    </div>
                </div>
            )}
        </div>
    )
})
