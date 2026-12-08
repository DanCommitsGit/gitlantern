import type { CommandPreview } from '../command-preview'
import { CONTEXT_STEP, type ContextGap, type LineRange } from '../diff-context'
import { CommandControl } from './CommandControl'

interface ContextExpanderProps {
    gap: ContextGap
    // The command that reads the lines, or null when they are read from disk.
    preview: CommandPreview | null
    onReveal(range: LineRange): void
}

export function ContextExpander({ gap, preview, onReveal }: ContextExpanderProps): React.JSX.Element {
    const lineCount = gap.range.last - gap.range.first + 1

    function revealButton(label: string, range: LineRange): React.JSX.Element {
        const button = (
            <button
                type="button"
                className="button button-quiet min-h-5.5 px-2 text-small"
                onClick={() => onReveal(range)}
            >
                {label}
            </button>
        )
        return preview === null ? button : <CommandControl preview={preview} render={button} />
    }

    return (
        <div className="flex min-h-7 items-center gap-1 border-y border-line bg-sunken px-1.5 font-sans text-ink-2">
            {gap.downStep && revealButton(`↓ ${CONTEXT_STEP} lines`, gap.downStep)}
            {revealButton(lineCount === 1 ? 'Show 1 line' : `Show all ${lineCount} lines`, gap.range)}
            {gap.upStep && revealButton(`↑ ${CONTEXT_STEP} lines`, gap.upStep)}
        </div>
    )
}
