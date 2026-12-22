import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, stashAction } from '../../../shared/git-actions'
import type { OperationKind } from '../../../shared/repository-types'
import { stashLossText } from '../operation-text'
import { DimWindowControls } from './DimWindowControls'

interface StashDuringOperationDialogProps {
    operation: OperationKind
    message: string
    includeUntracked: boolean
    onStash(): void
    onCancel(): void
}

export function StashDuringOperationDialog({
    operation,
    message,
    includeUntracked,
    onStash,
    onCancel
}: StashDuringOperationDialogProps): React.JSX.Element {
    const { title, body } = stashLossText(operation)
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">{title}</AlertDialog.Title>
                    <p className="text-ink-2">{body}</p>
                    <div className="command-box">
                        {formatCommand(stashAction(message, includeUntracked).typedArguments)}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onStash}>
                            Stash anyway
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
