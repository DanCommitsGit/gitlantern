import { splitCommitPreview } from '../commit-previews'
import { CommandControl } from './CommandControl'

interface SplitCommitButtonProps {
    hasStagedFiles: boolean
    isStepRunning: boolean
    // Why the rebase can't be moved on from this stop, or null.
    stepBlockedReason: string | null
    onSplit(): void
}

export function SplitCommitButton({
    hasStagedFiles,
    isStepRunning,
    stepBlockedReason,
    onSplit
}: SplitCommitButtonProps): React.JSX.Element {
    const reason = stepBlockedReason ?? (hasStagedFiles ? 'Unstage the staged files first' : null)
    const isDisabled = reason !== null || isStepRunning
    return (
        <CommandControl
            preview={splitCommitPreview()}
            note={reason ?? undefined}
            render={
                // aria-disabled rather than disabled, so hover and focus still show the reason.
                <button
                    className="button"
                    type="button"
                    aria-disabled={isDisabled}
                    onClick={() => !isDisabled && onSplit()}
                >
                    Split commit
                </button>
            }
        />
    )
}
