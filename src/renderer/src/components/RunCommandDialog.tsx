import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useState, type FormEvent } from 'react'
import { commandProblem } from '../../../shared/rebase-command'
import { shortHashOf } from '../../../shared/short-hash'
import { afterCommitText, AFTER_EVERY_COMMIT_TEXT, COMMAND_HINT } from '../run-command-text'
import { CommandField } from './CommandField'
import { DimWindowControls } from './DimWindowControls'

interface RunCommandDialogProps {
    // The picked commit the command can run after, or null when it can only run after every commit.
    pickedHash: string | null
    // Whether the picked commit is the choice the dialog opens with.
    startsAfterPicked: boolean
    // `afterHash` is null for a command that runs after every commit.
    onAdd(command: string, afterHash: string | null): void
    onCancel(): void
}

export function RunCommandDialog({
    pickedHash,
    startsAfterPicked,
    onAdd,
    onCancel
}: RunCommandDialogProps): React.JSX.Element {
    const [command, setCommand] = useState('')
    const [afterHash, setAfterHash] = useState(startsAfterPicked ? pickedHash : null)
    const [recentCommands, setRecentCommands] = useState<string[]>([])
    const canAdd = commandProblem(command) === null

    useEffect(() => {
        // The field works without suggestions.
        window.api.readRecentCommands().then(setRecentCommands, () => {})
    }, [])

    function add(event: FormEvent): void {
        event.preventDefault()
        if (canAdd) onAdd(command.trim(), afterHash)
    }

    const places = [null, ...(pickedHash === null ? [] : [pickedHash])]

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <form className="flex flex-col gap-3.5" onSubmit={add}>
                        <AlertDialog.Title className="text-title">Run a command</AlertDialog.Title>
                        <div className="flex flex-col gap-1">
                            <CommandField
                                label="Command"
                                value={command}
                                suggestions={recentCommands}
                                onChange={setCommand}
                            />
                            <span className="text-small text-ink-3">{COMMAND_HINT}</span>
                        </div>
                        <fieldset className="flex flex-col gap-1 text-ink-2">
                            <legend className="sr-only">When the command runs</legend>
                            {places.map((place) => (
                                <label key={place ?? 'every'} className="flex min-h-[1lh] items-center gap-2">
                                    <input
                                        type="radio"
                                        name="command-place"
                                        checked={afterHash === place}
                                        onChange={() => setAfterHash(place)}
                                    />
                                    <span className="centered-text">
                                        {place === null
                                            ? AFTER_EVERY_COMMIT_TEXT
                                            : afterCommitText(shortHashOf(place))}
                                    </span>
                                </label>
                            ))}
                        </fieldset>
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit" disabled={!canAdd}>
                                Add
                            </button>
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
