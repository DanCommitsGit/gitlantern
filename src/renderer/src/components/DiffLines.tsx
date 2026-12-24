import { useContext } from 'react'
import type { DiffLine } from '../../../shared/repository-types'
import type { DiffViewMode } from '../../../shared/settings'
import type { AlignedHunk, WordSegment } from '../diff-alignment'
import type { PickGesture } from '../hunk-picking'
import { splitRows, unifiedLines, wordLines, type MarkedLine, type WordLine } from '../diff-rows'
import { segmentSpans, wordLineSpans, type SegmentSpans } from '../diff-highlight'
import { LineTokensContext } from '../use-diff-highlight'
import type { Side } from './SplitPanes'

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

const UNIFIED_LINE_CLASS = 'grid grid-cols-[40px_40px_18px_auto]'
const SPLIT_CELL_CLASS = 'grid grid-cols-[40px_18px_auto]'

export const SPLIT_SUBGRID = 'grid grid-cols-subgrid *:col-span-2'

// Opaque, so code scrolling sideways passes under the line numbers.
const GUTTER_BACKGROUNDS: Record<DiffLine['kind'], string> = {
    context: 'bg-canvas',
    added: 'bg-add',
    removed: 'bg-del',
    'no-newline': 'bg-canvas'
}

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
export interface LinePicking {
    isPicked(line: DiffLine): boolean
    start(line: DiffLine, gesture: PickGesture): void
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

const isChange = (kind: DiffLine['kind']): boolean => kind === 'added' || kind === 'removed'

function LineNumber({ kind, number, line, picking }: LineNumberProps): React.JSX.Element {
    // Git's kind decides: Split can draw a line git changed as unchanged, and the reverse.
    const isPickable = picking !== null && isChange(line.kind)
    if (!isPickable) {
        return <span className={`pr-2 text-right select-none ${LINE_NUMBER_COLORS[kind]}`}>{number}</span>
    }
    const color = picking.isPicked(line)
        ? 'bg-lamp-fill text-lamp-on'
        : `group-hover/numbers:bg-lamp-tint hover:bg-lamp-tint ${LINE_NUMBER_COLORS[kind]}`
    return (
        <span
            className={`cursor-pointer pr-2 text-right select-none ${color}`}
            data-pick-line={picking.keyOf(line)}
            onMouseDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                const isToggle = event.ctrlKey || event.metaKey
                picking.start(line, isToggle ? 'toggle' : event.shiftKey ? 'extend' : 'replace')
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
            {/* Hovering over either number tints both, as picking the line does. */}
            <span className="group/numbers col-span-2 grid grid-cols-subgrid">
                <LineNumber kind={kind} number={line.oldLineNumber} line={line} picking={picking} />
                <LineNumber kind={kind} number={line.newLineNumber} line={line} picking={picking} />
            </span>
            <span>{LINE_MARKERS[kind]}</span>
            <LineText marked={marked} />
        </div>
    )
}

interface SplitCellProps {
    marked: MarkedLine | null
    side: Side
    picking: LinePicking | null
    // True when both sides share one grid row, so the new side draws the divider between them.
    isBesideOtherSide: boolean
}

function SplitCell({ marked, side, picking, isBesideOtherSide }: SplitCellProps): React.JSX.Element {
    const divider = isBesideOtherSide && side === 'new' ? 'border-l border-line' : ''
    if (marked === null) return <div className={`${SPLIT_CELL_CLASS} ${divider} diff-empty-cell min-h-5`} />
    const { line, kind } = marked
    return (
        <div className={`${SPLIT_CELL_CLASS} ${divider} ${LINE_CLASSES[kind]}`}>
            <span className={`sticky left-0 col-span-2 grid grid-cols-subgrid ${GUTTER_BACKGROUNDS[kind]}`}>
                <LineNumber
                    kind={kind}
                    number={side === 'old' ? line.oldLineNumber : line.newLineNumber}
                    line={line}
                    picking={picking}
                />
                <span>{LINE_MARKERS[kind]}</span>
            </span>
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
    // The one side of Split to draw, or null to draw both sides in one grid.
    side: Side | null
}

export function HunkLines({ hunk, mode, picking, side }: HunkLinesProps): React.JSX.Element {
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
            if (side !== null) {
                return (
                    <>
                        {splitRows(hunk).map((row, index) => (
                            <SplitCell
                                key={index}
                                marked={side === 'old' ? row.left : row.right}
                                side={side}
                                picking={picking}
                                isBesideOtherSide={false}
                            />
                        ))}
                    </>
                )
            }
            return (
                <div className={SPLIT_SUBGRID}>
                    {splitRows(hunk).map((row, index) => (
                        <div key={index} className="grid grid-cols-subgrid">
                            <SplitCell marked={row.left} side="old" picking={picking} isBesideOtherSide />
                            <SplitCell marked={row.right} side="new" picking={picking} isBesideOtherSide />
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
