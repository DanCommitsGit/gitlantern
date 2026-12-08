import type { ConflictText } from '../../../shared/conflict-text'
import type { ConflictSide } from '../../../shared/git-actions'
import { sideLabelOf, type ConflictSides } from '../conflict-sides'
import { useScrollTogether } from '../use-scroll-together'
import { ConflictBlocks } from './ConflictBlocks'

interface ConflictPanesProps {
    conflictText: ConflictText
    // Each side's whole file, or null when it isn't text.
    ours: string | null
    theirs: string | null
    sides: ConflictSides
    onChange(conflictText: ConflictText): void
}

function SidePane({
    side,
    sides,
    text,
    scrollRef,
    onScroll
}: {
    side: ConflictSide
    sides: ConflictSides
    text: string | null
    scrollRef(element: HTMLElement | null): void
    onScroll(event: React.UIEvent<HTMLElement>): void
}): React.JSX.Element {
    return (
        <div className="flex min-w-0 flex-1 flex-col">
            <div className="conflict-side border-b border-line" data-side={side}>
                <span className="conflict-side-name">{sideLabelOf(sides, side)}</span>
            </div>
            <div className="conflict-scroll px-3 whitespace-pre" ref={scrollRef} onScroll={onScroll}>
                {text ?? <span className="font-sans text-small text-ink-3">Not text</span>}
            </div>
        </div>
    )
}

/** The two versions git merged, with the editable result between them. */
export function ConflictPanes({
    conflictText,
    ours,
    theirs,
    sides,
    onChange
}: ConflictPanesProps): React.JSX.Element {
    const { register, onScroll } = useScrollTogether()

    return (
        <div className="flex min-h-0 flex-1 divide-x divide-line">
            <SidePane side="ours" sides={sides} text={ours} scrollRef={register(0)} onScroll={onScroll} />
            <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex min-h-6 items-center border-b border-line px-3 text-small font-semibold text-ink-2">
                    Result
                </div>
                <ConflictBlocks
                    conflictText={conflictText}
                    sides={sides}
                    scrollRef={register(1)}
                    onScroll={onScroll}
                    onChange={onChange}
                />
            </div>
            <SidePane side="theirs" sides={sides} text={theirs} scrollRef={register(2)} onScroll={onScroll} />
        </div>
    )
}
