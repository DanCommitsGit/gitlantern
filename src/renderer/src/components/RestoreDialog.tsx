import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, restoreFilesAction } from '../../../shared/git-actions'
import type { FileChange } from '../../../shared/repository-types'
import { trashNameOf } from '../../../shared/trash-name'
import { restoreTextOf } from '../restore-text'
import { DimWindowControls } from './DimWindowControls'

interface RestoreDialogProps {
    changes: FileChange[]
    onRestore(): void
    onCancel(): void
}

export function RestoreDialog({ changes, onRestore, onCancel }: RestoreDialogProps): React.JSX.Element {
    const text = restoreTextOf(changes, trashNameOf(window.api.platform))

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title break-all">{text.title}</AlertDialog.Title>
                    <AlertDialog.Description>{text.description}</AlertDialog.Description>
                    {text.trackedPaths.length > 0 && (
                        <div className="command-box whitespace-pre-wrap">
                            {formatCommand(restoreFilesAction(text.trackedPaths).typedArguments)}
                        </div>
                    )}
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onRestore}>
                            {text.buttonLabel}
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
