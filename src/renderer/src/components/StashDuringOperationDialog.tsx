import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, type GitAction } from '../../../shared/git-actions'
import type { OperationKind } from '../../../shared/repository-types'
import { stashLossText } from '../operation-text'
import { DimWindowControls } from './DimWindowControls'

interface StashDuringOperationDialogProps {
    operation: OperationKind
    action: GitAction
    onStash(): void
    onCancel(): void
}

export function StashDuringOperationDialog({
    operation,
    action,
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
                    <div className="command-box">{formatCommand(action.typedArguments)}</div>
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
