import { useCallback, useEffect, useLayoutEffect, useRef, type Ref } from 'react'
import type { TypedCommandState } from '../../../shared/typed-command/typed-command-state'
import { isNoAnswer } from '../../../shared/typed-command/no-answer'
import { hasFailed } from '../typed-command/command-end'
import { oneLine } from '../typed-command/typed-line-text'
import { AnsiText } from './AnsiText'

// How close to the end of the output, in pixels, still counts as reading the end.
const END_MARGIN = 4

/** The command that runs or ran, and what it printed. */
export function TypedCommandOutput({
    command,
    ref
}: {
    command: TypedCommandState
    ref: Ref<HTMLDivElement>
}): React.JSX.Element {
    const { text, output, isCut, isRunning, onlyReads, wasStopped } = command
    // A command that only reads keeps the start of what it prints, and others keep the end.
    const hasOnlyStart = isCut && onlyReads
    const outputRef = useRef<HTMLDivElement>(null)
    // New output scrolls into view unless someone has scrolled up to read. A command that only reads prints what
    // matters most first, such as the newest commits, so its output stays at the top.
    const isAtEnd = useRef(!onlyReads)
    const lastScrollTop = useRef(0)
    const scrollToEnd = useCallback(() => {
        const element = outputRef.current
        if (element !== null && isAtEnd.current) element.scrollTop = element.scrollHeight
    }, [])
    useLayoutEffect(scrollToEnd, [output, scrollToEnd])
    // The output gets shorter when the list of commands appears under it, which moves the end out of view.
    useEffect(() => {
        const element = outputRef.current
        if (element === null) return
        const observer = new ResizeObserver(scrollToEnd)
        observer.observe(element)
        return () => observer.disconnect()
    }, [scrollToEnd])

    let ending: React.JSX.Element | null = null
    if (hasFailed(command)) ending = <span className="flex-none text-danger">Failed</span>
    else if (!isRunning && isNoAnswer(command))
        ending = <span className="flex-none text-ink-3">Exit code 1</span>
    else if (!isRunning && wasStopped) ending = <span className="flex-none text-ink-3">Stopped</span>
    const emptyText = isRunning ? 'No output yet' : 'The command printed nothing'

    return (
        <div className="flex min-h-0 flex-col gap-1.5 px-1 pt-1">
            <div className="flex items-baseline gap-2">
                <span className="line-clamp-3 min-w-0 flex-1 font-mono text-code wrap-anywhere">
                    {oneLine(text)}
                </span>
                {ending}
            </div>
            {isCut && (
                <p className="text-small text-ink-3">
                    {hasOnlyStart ? 'Only the start is shown' : 'Only the end is shown'}
                </p>
            )}
            <div
                ref={(element) => {
                    outputRef.current = element
                    if (typeof ref === 'function') ref(element)
                    else if (ref) ref.current = element
                }}
                className="output max-h-[45vh] min-h-10 overflow-auto"
                tabIndex={0}
                aria-label="Output"
                role="log"
                onScroll={(event) => {
                    const { scrollTop, scrollHeight, clientHeight } = event.currentTarget
                    // Only scrolling up leaves the end: a shorter box also ends up away from it.
                    if (scrollHeight - scrollTop - clientHeight <= END_MARGIN) isAtEnd.current = true
                    else if (scrollTop < lastScrollTop.current) isAtEnd.current = false
                    lastScrollTop.current = scrollTop
                }}
            >
                {output ? <AnsiText text={output} /> : emptyText}
            </div>
        </div>
    )
}
