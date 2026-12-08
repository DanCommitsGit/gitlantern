import { AlertDialog } from '@base-ui/react/alert-dialog'
import type { CommandPreview } from '../command-preview'
import { CommandButton } from './CommandButton'
import { DimWindowControls } from './DimWindowControls'

interface StoppedCommandDialogProps {
    // What stopped, such as "Merge of fix".
    commandName: string
    hasConflicts: boolean
    output: string
    abortPreview: CommandPreview
    abortLabel: string
    onAbort(): void
    onGoToChanges(): void
}

/** Shown when a merge, rebase, squash, cherry-pick or revert stops partway, with git's output. */
export function StoppedCommandDialog({
    commandName,
    hasConflicts,
    output,
    abortPreview,
    abortLabel,
    onAbort,
    onGoToChanges
}: StoppedCommandDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onGoToChanges()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        {commandName} stopped{hasConflicts ? ' on a conflict' : ''}
                    </AlertDialog.Title>
                    <div className="output">{output}</div>
                    <div className="command-box">{abortPreview.typedCommand}</div>
                    <div className="flex items-center justify-end gap-2">
                        <CommandButton className="button" preview={abortPreview} onClick={onAbort}>
                            {abortLabel}
                        </CommandButton>
                        <button className="button button-primary" type="button" onClick={onGoToChanges}>
                            Go to Changes
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
