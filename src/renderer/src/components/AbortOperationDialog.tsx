import { AlertDialog } from '@base-ui/react/alert-dialog'
import { abortOperationAction, formatCommand } from '../../../shared/git-actions'
import type { Operation } from '../../../shared/repository-types'
import { abortLossText, keepGoingLabel } from '../operation-text'
import { DimWindowControls } from './DimWindowControls'

interface AbortOperationDialogProps {
    operation: Operation
    onKeepGoing(): void
    onAbort(): void
}

export function AbortOperationDialog({
    operation,
    onKeepGoing,
    onAbort
}: AbortOperationDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onKeepGoing()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Abort the {operation.kind}?</AlertDialog.Title>
                    <AlertDialog.Description>{abortLossText(operation)}</AlertDialog.Description>
                    <div className="command-box">
                        {formatCommand(abortOperationAction(operation.kind).typedArguments)}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">
                            {keepGoingLabel(operation.kind)}
                        </AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onAbort}>
                            Abort
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
