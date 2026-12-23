import { COMMAND_HINT } from '../run-command-text'
import { CommandField } from './CommandField'

interface CommandDetailsProps {
    command: string
    disabled: boolean
    onChange(command: string): void
}

/** The selected command of a rebase list, in place of commit details. */
export function CommandDetails({ command, disabled, onChange }: CommandDetailsProps): React.JSX.Element {
    return (
        <section className="pane flex-1">
            <div className="flex flex-col gap-1 p-3">
                <CommandField label="Command" value={command} disabled={disabled} onChange={onChange} />
                <span className="text-small text-ink-3">{COMMAND_HINT}</span>
            </div>
        </section>
    )
}
