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
                <span className="min-w-0 flex-1 truncate font-mono text-code" tabIndex={0}>
                    {oneLine(line)}
                </span>
            </TextTooltip>
            <DismissButton label="Close these commits" onClick={onClose} />
        </div>
    )
}
