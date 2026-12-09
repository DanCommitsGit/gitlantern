import { memo, useContext, useEffect, useMemo, useRef } from 'react'
import type { PatchOperation } from '../../../shared/git-actions'
import type { DiffHunk, DiffLine, FileSource } from '../../../shared/repository-types'
import type { DiffViewMode } from '../../../shared/settings'
import { alignDiff, type AlignedHunk, type WordSegment } from '../diff-alignment'
import type { DiffPiece, LineRange } from '../diff-context'
import {
    splitRows,
    unifiedLines,
    withEndOfFileLine,
    wordLines,
    type MarkedLine,
    type WordLine
} from '../diff-rows'
import { segmentSpans, wordLineSpans, type SegmentSpans } from '../diff-highlight'
import { fileSourcePreview } from '../diff-view-mode'
import { isLinePicked, pickedLineIndexes } from '../hunk-picking'
import { LineTokensContext } from '../use-diff-highlight'
import { useHunkPick } from '../use-hunk-pick'
import { ContextExpander } from './ContextExpander'
import { HunkButtons } from './HunkButtons'

/** What the hunk buttons can do with this diff. The first operation is the one Space runs. */
export interface HunkActions {
    operations: PatchOperation[]
    // pickedLineIndexes index into hunk.lines, or are null for the whole hunk.
    onApply(operation: PatchOperation, hunk: DiffHunk, pickedLineIndexes: number[] | null): void
}

const LINE_CLASSES: Record<DiffLine['kind'], string> = {
    context: '',
    added: 'bg-add text-add-ink',
    removed: 'bg-del text-del-ink',
    'no-newline': 'text-ink-3'
}

// Changed lines color their numbers like their text.
const LINE_NUMBER_COLORS: Record<DiffLine['kind'], string> = {
    context: 'text-ink-3',
    added: '',
    removed: '',
    'no-newline': 'text-ink-3'
}

const WORD_MARK_CLASSES: Record<DiffLine['kind'], string> = {
    context: '',
    added: 'bg-add-word',
    removed: 'bg-del-word',
    'no-newline': ''
}

const UNIFIED_LINE_CLASS = 'grid grid-cols-[40px_40px_18px_minmax(0,1fr)]'
const SPLIT_CELL_CLASS = 'grid grid-cols-[40px_18px_minmax(0,1fr)]'

// Every Split row shares the diff's two columns, so each side is as wide as its longest line unless lines wrap.
const SPLIT_COLUMNS = {
    wrapping: 'grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)] *:col-span-2',
    scrolling: 'grid grid-cols-[minmax(max-content,1fr)_minmax(max-content,1fr)] *:col-span-2'
}
const SPLIT_SUBGRID = 'grid grid-cols-subgrid *:col-span-2'

const TOKEN_CLASS = 'text-(color:--shiki-light) dark:text-(color:--shiki-dark)'

const LINE_MARKERS: Record<DiffLine['kind'], string> = {
    context: '',
    added: '+',
    removed: '-',
    'no-newline': ''
}

const WORD_CLASSES: Record<WordLine['segments'][number]['kind'], string> = {
    common: '',
    added: 'bg-add-word text-add-ink',
    removed: 'bg-del-word text-del-ink line-through'
}

// Picking lines of one hunk by their line numbers.
interface LinePicking {
    isPicked(line: DiffLine): boolean
    start(line: DiffLine, extend: boolean): void
    dragOver(line: DiffLine): void
    // The data-pick-line key that keyboard picks scroll to.
    keyOf(line: DiffLine): string
}

interface LineNumberProps {
    kind: DiffLine['kind']
    number: number | null
    line: DiffLine
    picking: LinePicking | null
}

function LineNumber({ kind, number, line, picking }: LineNumberProps): React.JSX.Element {
    const isPickable = picking !== null && (kind === 'added' || kind === 'removed')
    if (!isPickable) {
        return <span className={`pr-2 text-right select-none ${LINE_NUMBER_COLORS[kind]}`}>{number}</span>
    }
    const color = picking.isPicked(line) ? 'bg-lamp-fill text-lamp-on' : LINE_NUMBER_COLORS[kind]
    return (
        <span
            className={`cursor-pointer pr-2 text-right select-none ${color}`}
            data-pick-line={picking.keyOf(line)}
            onMouseDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                picking.start(line, event.shiftKey)
            }}
            onMouseEnter={() => picking.dragOver(line)}
        >
            {number}
        </span>
    )
}

function CodeText({
    segments,
    classOf
}: {
    segments: SegmentSpans[]
    classOf(kind: WordSegment['kind']): string
}): React.JSX.Element {
    return (
        <span className="diff-code">
            {segments.map((segment, segmentIndex) => (
                <span key={segmentIndex} className={classOf(segment.kind)}>
                    {segment.spans.map((span, spanIndex) =>
                        span.style === undefined ? (
                            span.text
                        ) : (
                            <span key={spanIndex} className={TOKEN_CLASS} style={span.style}>
                                {span.text}
                            </span>
                        )
                    )}
                </span>
            ))}
        </span>
    )
}

// Marks the words that differ from the line's partner on the other side.
function LineText({ marked }: { marked: MarkedLine }): React.JSX.Element {
    const tokensOf = useContext(LineTokensContext)
    return (
        <CodeText
            segments={segmentSpans(marked.line, marked.segments, tokensOf)}
            classOf={(kind) => (kind === 'common' ? '' : WORD_MARK_CLASSES[marked.kind])}
        />
    )
}

function UnifiedLine({
    marked,
    picking
}: {
    marked: MarkedLine
    picking: LinePicking | null
}): React.JSX.Element {
    const { line, kind } = marked
    return (
        <div className={`${UNIFIED_LINE_CLASS} ${LINE_CLASSES[kind]}`}>
            <LineNumber kind={kind} number={line.oldLineNumber} line={line} picking={picking} />
            <LineNumber kind={kind} number={line.newLineNumber} line={line} picking={picking} />
            <span>{LINE_MARKERS[kind]}</span>
            <LineText marked={marked} />
        </div>
    )
}

interface SplitCellProps {
    marked: MarkedLine | null
    side: 'old' | 'new'
    picking: LinePicking | null
}

function SplitCell({ marked, side, picking }: SplitCellProps): React.JSX.Element {
    const divider = side === 'new' ? 'border-l border-line' : ''
    if (marked === null) return <div className={`${SPLIT_CELL_CLASS} ${divider} min-h-5 bg-sunken`} />
    const { line, kind } = marked
    return (
        <div className={`${SPLIT_CELL_CLASS} ${divider} ${LINE_CLASSES[kind]}`}>
            <LineNumber
                kind={kind}
                number={side === 'old' ? line.oldLineNumber : line.newLineNumber}
                line={line}
                picking={picking}
            />
            <span>{LINE_MARKERS[kind]}</span>
            <LineText marked={marked} />
        </div>
    )
}

function WordsLine({ line }: { line: WordLine }): React.JSX.Element {
    const tokensOf = useContext(LineTokensContext)
    return (
        <div className={`${UNIFIED_LINE_CLASS} ${line.isNote ? LINE_CLASSES['no-newline'] : ''}`}>
            <span className="pr-2 text-right text-ink-3 select-none">{line.oldLineNumber}</span>
            <span className="pr-2 text-right text-ink-3 select-none">{line.newLineNumber}</span>
            <span />
            <CodeText segments={wordLineSpans(line, tokensOf)} classOf={(kind) => WORD_CLASSES[kind]} />
        </div>
    )
}

interface HunkLinesProps {
    hunk: AlignedHunk
    mode: DiffViewMode
    picking: LinePicking | null
}

function HunkLines({ hunk, mode, picking }: HunkLinesProps): React.JSX.Element {
    switch (mode) {
        case 'unified':
            return (
                <>
                    {unifiedLines(hunk).map((marked, index) => (
                        <UnifiedLine key={index} marked={marked} picking={picking} />
                    ))}
                </>
            )
        case 'split':
            return (
                <div className={SPLIT_SUBGRID}>
                    {splitRows(hunk).map((row, index) => (
                        <div key={index} className="grid grid-cols-subgrid">
                            <SplitCell marked={row.left} side="old" picking={picking} />
                            <SplitCell marked={row.right} side="new" picking={picking} />
                        </div>
                    ))}
                </div>
            )
        case 'words':
            return (
                <>
                    {wordLines(hunk).map((line, index) => (
                        <WordsLine key={index} line={line} />
                    ))}
                </>
            )
    }
}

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
    const picking = useHunkPick(hunks)
    const { pick } = picking
    const scrollRef = useRef<HTMLDivElement>(null)
    // True when the keyboard made the pick, so it scrolls into view once drawn.
    const isPickedByKeyboard = useRef(false)
    const shownHunks = reachesEndOfFile ? withEndOfFileLine(hunks) : hunks
    const alignedHunks = alignDiff(shownHunks)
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
        hunkActions?.onApply(operation, hunks[hunkIndex], isThisHunk ? pickedLineIndexes(hunks, pick) : null)
    }

    function linePickingOf(hunkIndex: number): LinePicking | null {
        if (hunkActions === null || mode === 'words' || blockedReason !== null) return null
        const indexes = new Map(hunks[hunkIndex].lines.map((line, index) => [line, index]))
        const indexOf = (line: DiffLine): number => indexes.get(line) ?? -1
        return {
            isPicked: (line) => isLinePicked(hunks, pick, hunkIndex, indexOf(line)),
            start: (line, extend) => picking.startLinePick(hunkIndex, indexOf(line), extend),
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

    return (
        <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-auto"
            tabIndex={hunkActions === null ? undefined : 0}
            onKeyDown={handleKeyDown}
        >
            <div
                className={`font-mono text-code leading-5 ${wrapLines ? 'diff-wraps w-full' : 'w-fit min-w-full'} ${mode === 'split' ? SPLIT_COLUMNS[wrapLines ? 'wrapping' : 'scrolling'] : ''}`}
            >
                {pieces.map((piece) => {
                    if (piece.kind === 'context') {
                        const aligned = alignedContext.get(piece)
                        return (
                            aligned && (
                                <HunkLines
                                    key={`lines ${piece.lines[0].newLineNumber}`}
                                    hunk={aligned}
                                    mode={mode}
                                    picking={null}
                                />
                            )
                        )
                    }
                    if (piece.kind === 'gap') {
                        return (
                            <ContextExpander
                                key={`gap ${piece.gap.range.first}`}
                                gap={piece.gap}
                                preview={revealPreview}
                                onReveal={onReveal}
                            />
                        )
                    }
                    const index = piece.hunkIndex
                    const hunk = shownHunks[index]
                    const isPicked = pick?.hunkIndex === index
                    const lineCount = isPicked ? (pickedLineIndexes(hunks, pick)?.length ?? null) : null
                    return (
                        <div
                            key={hunk.header}
                            className={`group ${mode === 'split' ? SPLIT_SUBGRID : ''}`}
                            data-hunk={index}
                        >
                            <div className="flex min-h-7.5 items-center gap-3 border-y border-line bg-sunken px-3 py-0.5 font-mono text-small leading-[1.4] text-ink-3">
                                <span className="min-w-0 flex-1 whitespace-pre">{hunk.header}</span>
                                {hunkActions !== null && (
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
                            />
                        </div>
                    )
                })}
            </div>
        </div>
    )
})
