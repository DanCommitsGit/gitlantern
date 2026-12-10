import { useLayoutEffect, useRef } from 'react'

export type Side = 'old' | 'new'

interface SplitPanesProps {
    // Classes for the lines inside each pane, such as the font.
    linesClassName: string
    // Both sides must have the same rows at the same heights, so one scroll position fits both.
    old: React.ReactNode
    new: React.ReactNode
}

function maxScrollLeftOf(pane: HTMLElement): number {
    return pane.scrollWidth - pane.clientWidth
}

function maxScrollTopOf(pane: HTMLElement): number {
    return pane.scrollHeight - pane.clientHeight
}

const LINES_MARKER = 'split-pane-lines'

// The container is as wide as the pane minus its scrollbar, so the pinned bars' 100cqw matches the visible area.
function PaneLines({
    className,
    children
}: {
    className: string
    children: React.ReactNode
}): React.JSX.Element {
    return (
        <div className="@container">
            <div className={`${LINES_MARKER} ${className} w-fit min-w-full`}>{children}</div>
        </div>
    )
}

/** The two sides of a Split diff in half-width panes that scroll together, up and down and sideways. */
export function SplitPanes({ linesClassName, old, new: newSide }: SplitPanesProps): React.JSX.Element {
    const oldPane = useRef<HTMLDivElement>(null)
    const newPane = useRef<HTMLDivElement>(null)
    // The pane whose next scroll event comes from following the other pane, not from the user.
    const followingPane = useRef<HTMLElement | null>(null)

    // When either side has lines too long for its pane, both get a sideways scrollbar,
    // so both panes are the same height and the rows stay level at the bottom.
    useLayoutEffect(() => {
        const oldElement = oldPane.current
        const newElement = newPane.current
        if (oldElement === null || newElement === null) return
        const panes = [oldElement, newElement]
        const matchScrollbars = (): void => {
            for (const pane of panes) pane.style.overflowX = ''
            const isTooWide = maxScrollLeftOf(oldElement) > 0 || maxScrollLeftOf(newElement) > 0
            for (const pane of panes) pane.style.overflowX = isTooWide ? 'scroll' : ''
        }
        matchScrollbars()
        const observer = new ResizeObserver(matchScrollbars)
        for (const pane of panes) {
            observer.observe(pane)
            const lines = pane.querySelector(`.${LINES_MARKER}`)
            if (lines !== null) observer.observe(lines)
        }
        return () => observer.disconnect()
    }, [])

    function follow(event: React.UIEvent<HTMLElement>): void {
        const source = event.currentTarget
        if (followingPane.current === source) {
            followingPane.current = null
            return
        }
        const target = source === oldPane.current ? newPane.current : oldPane.current
        if (target === null) return
        const top = Math.min(source.scrollTop, maxScrollTopOf(target))
        const left = Math.min(source.scrollLeft, maxScrollLeftOf(target))
        if (Math.abs(target.scrollTop - top) < 1 && Math.abs(target.scrollLeft - left) < 1) return
        followingPane.current = target
        target.scrollTop = top
        target.scrollLeft = left
    }

    return (
        <div className="flex h-full">
            <div ref={oldPane} className="min-w-0 flex-1 basis-0 overflow-auto" onScroll={follow}>
                <PaneLines className={linesClassName}>{old}</PaneLines>
            </div>
            <div
                ref={newPane}
                className="min-w-0 flex-1 basis-0 overflow-auto border-l border-line"
                onScroll={follow}
            >
                <PaneLines className={linesClassName}>{newSide}</PaneLines>
            </div>
        </div>
    )
}
