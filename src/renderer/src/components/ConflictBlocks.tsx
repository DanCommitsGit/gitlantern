import {
    editConflictText,
    pickConflictSide,
    type ConflictChoice,
    type ConflictText
} from '../../../shared/conflict-text'
import type { ConflictSide } from '../../../shared/git-actions'
import { sideLabelOf, sideNameOf, type ConflictSides } from '../conflict-sides'

interface ConflictBlocksProps {
    conflictText: ConflictText
    sides: ConflictSides
    // For the three-pane layout, which scrolls the panes together.
    scrollRef?(element: HTMLElement | null): void
    onScroll?(event: React.UIEvent<HTMLElement>): void
    onChange(conflictText: ConflictText): void
}

function SideLines({
    side,
    sides,
    lines
}: {
    side: ConflictSide
    sides: ConflictSides
    lines: string[]
}): React.JSX.Element {
    return (
        <div className="conflict-side" data-side={side}>
            <div className="conflict-side-name">{sideLabelOf(sides, side)}</div>
            {lines.length === 0 ? (
                <div className="font-sans text-small text-ink-3">No lines</div>
            ) : (
                lines.map((line, index) => <div key={index}>{line === '' ? ' ' : line}</div>)
            )}
        </div>
    )
}

/** The file as it will be saved, with each conflict shown in place and the rest editable. */
export function ConflictBlocks({
    conflictText,
    sides,
    scrollRef,
    onScroll,
    onChange
}: ConflictBlocksProps): React.JSX.Element {
    function pick(index: number, choice: ConflictChoice): void {
        onChange(pickConflictSide(conflictText, index, choice))
    }

    return (
        <div className="conflict-scroll" ref={scrollRef} onScroll={onScroll}>
            {conflictText.segments.map((segment, index) =>
                segment.kind === 'text' ? (
                    <textarea
                        key={index}
                        className="conflict-text"
                        aria-label="File text"
                        spellCheck={false}
                        wrap="off"
                        value={segment.lines.join('\n')}
                        onChange={(event) =>
                            onChange(editConflictText(conflictText, index, event.target.value.split('\n')))
                        }
                    />
                ) : (
                    <div key={index} className="conflict-block">
                        <div className="flex gap-2 px-3 py-1.5 font-sans">
                            <button className="button" type="button" onClick={() => pick(index, 'ours')}>
                                Use {sideNameOf(sides, 'ours')}
                                {sides.ours !== null && <span className="text-ink-3">ours</span>}
                            </button>
                            <button className="button" type="button" onClick={() => pick(index, 'theirs')}>
                                Use {sideNameOf(sides, 'theirs')}
                                {sides.theirs !== null && <span className="text-ink-3">theirs</span>}
                            </button>
                            <button className="button" type="button" onClick={() => pick(index, 'both')}>
                                Use both
                            </button>
                        </div>
                        <SideLines side="ours" sides={sides} lines={segment.ours} />
                        <SideLines side="theirs" sides={sides} lines={segment.theirs} />
                    </div>
                )
            )}
        </div>
    )
}
