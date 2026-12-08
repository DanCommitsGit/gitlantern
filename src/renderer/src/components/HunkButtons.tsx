import type { PatchOperation } from '../../../shared/git-actions'
import { hunkActionLabel, hunkActionPreview } from '../hunk-action-text'
import { CommandControl } from './CommandControl'
import { TextTooltip } from './TextTooltip'

interface HunkButtonsProps {
    operations: PatchOperation[]
    // null for the whole hunk.
    lineCount: number | null
    isPicked: boolean
    // Why the buttons do nothing, shown on hover and focus; null when they work.
    blockedReason: string | null
    onApply(operation: PatchOperation): void
}

// Shown while the hunk is hovered or picked, or a button has focus.
export function HunkButtons({
    operations,
    lineCount,
    isPicked,
    blockedReason,
    onApply
}: HunkButtonsProps): React.JSX.Element {
    return (
        <div
            className={`flex flex-none gap-1.5 font-sans ${isPicked ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}
        >
            {operations.map((operation) => {
                const label = hunkActionLabel(operation, lineCount)
                if (blockedReason !== null) {
                    // aria-disabled rather than disabled, so hover and focus still show the reason.
                    return (
                        <TextTooltip key={operation} text={blockedReason}>
                            <button
                                type="button"
                                aria-disabled="true"
                                className="button min-h-5.5 px-2 text-small"
                            >
                                {label}
                            </button>
                        </TextTooltip>
                    )
                }
                return (
                    <CommandControl
                        key={operation}
                        preview={hunkActionPreview(operation, lineCount)}
                        render={
                            <button
                                type="button"
                                className={`button min-h-5.5 px-2 text-small ${operation === 'restore' ? 'text-danger' : ''}`}
                                onClick={() => onApply(operation)}
                            >
                                {label}
                            </button>
                        }
                    />
                )
            })}
        </div>
    )
}
