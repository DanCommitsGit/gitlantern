interface ExplanationLineProps {
    // For aria-describedby.
    id: string
    text: string | undefined
    command: string | undefined
    // Keeps a line for the command, also while there is none.
    showsCommand: boolean
}

/** The lines under a picker's list about the highlighted item. Each keeps one line of height while empty. */
export function ExplanationLine({
    id,
    text,
    command,
    showsCommand
}: ExplanationLineProps): React.JSX.Element {
    return (
        <div className="flex flex-none flex-col gap-1 border-t border-line px-2 py-1.5 text-small">
            <span id={id} className="line-clamp-2 min-h-[1lh] wrap-anywhere text-ink-3">
                {text}
            </span>
            {showsCommand && <span className="command h-[1lh] truncate">{command}</span>}
        </div>
    )
}
