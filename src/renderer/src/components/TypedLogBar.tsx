import { Terminal } from 'lucide-react'
import { oneLine } from '../typed-command/typed-line-text'
import { DismissButton } from './DismissButton'
import { TextTooltip } from './TextTooltip'

/** The command whose commits are listed, and the way back to the log. */
export function TypedLogBar({ line, onClose }: { line: string; onClose(): void }): React.JSX.Element {
    return (
        <div className="flex flex-none items-center gap-2 border-b border-line p-3">
            <Terminal className="size-4 flex-none" aria-hidden="true" />
            <TextTooltip text={line}>
                <span className="flex min-h-[1lh] min-w-0 flex-1 items-center" tabIndex={0}>
                    <span className="centered-label font-mono text-code">{oneLine(line)}</span>
                </span>
            </TextTooltip>
            <DismissButton label="Close these commits" onClick={onClose} />
        </div>
    )
}
