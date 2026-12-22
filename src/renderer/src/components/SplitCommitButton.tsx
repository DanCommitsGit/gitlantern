import { splitCommitPreview } from '../commit-previews'
import { CommandControl } from './CommandControl'

interface SplitCommitButtonProps {
    hasStagedFiles: boolean
    isStepRunning: boolean
    onSplit(): void
}

export function SplitCommitButton({
    hasStagedFiles,
    isStepRunning,
    onSplit
}: SplitCommitButtonProps): React.JSX.Element {
    const isDisabled = hasStagedFiles || isStepRunning
    return (
        <CommandControl
            preview={splitCommitPreview()}
            note={hasStagedFiles ? 'Unstage the staged files first' : undefined}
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
