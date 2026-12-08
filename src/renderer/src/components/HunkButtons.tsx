import type { PatchOperation } from '../../../shared/git-actions'
import { hunkActionLabel, hunkActionPreview } from '../hunk-action-text'
import { CommandControl } from './CommandControl'

interface HunkButtonsProps {
    operations: PatchOperation[]
    // null for the whole hunk.
    lineCount: number | null
    isPicked: boolean
    onApply(operation: PatchOperation): void
}

// Shown while the hunk is hovered or picked, or a button has focus.
export function HunkButtons({
    operations,
    lineCount,
    isPicked,
    onApply
}: HunkButtonsProps): React.JSX.Element {
    return (
        <div
            className={`flex flex-none gap-1.5 font-sans ${isPicked ? '' : 'opacity-0 group-hover:opacity-100 focus-within:opacity-100'}`}
        >
            {operations.map((operation) => (
                <CommandControl
                    key={operation}
                    preview={hunkActionPreview(operation, lineCount)}
                    render={
                        <button
                            type="button"
                            className={`button min-h-5.5 px-2 text-small ${operation === 'restore' ? 'text-danger' : ''}`}
                            onClick={() => onApply(operation)}
                        >
                            {hunkActionLabel(operation, lineCount)}
                        </button>
                    }
                />
            ))}
        </div>
    )
}
