import { SquareTerminal } from 'lucide-react'
import { AFTER_EVERY_COMMIT_TEXT } from '../run-command-text'
import { CommandField } from './CommandField'
import { DismissButton } from './DismissButton'

interface EveryCommitCommandProps {
    command: string
    disabled: boolean
    onChange(command: string): void
    onRemove(): void
}

/** The command that runs after every commit of the rebase list, on a line of its own above the rows. */
export function EveryCommitCommand({
    command,
    disabled,
    onChange,
    onRemove
}: EveryCommitCommandProps): React.JSX.Element {
    return (
        <div className="flex flex-none items-center gap-2 border-b border-line py-2 pr-2 pl-3">
            <SquareTerminal className="size-4 flex-none text-ink-3" aria-hidden="true" />
            <CommandField
                label={AFTER_EVERY_COMMIT_TEXT}
                labelPlace="beside"
                value={command}
                disabled={disabled}
                onChange={onChange}
            />
            <DismissButton label="Remove the command" disabled={disabled} onClick={onRemove} />
        </div>
    )
}
