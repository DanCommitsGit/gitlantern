import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, type GitAction } from '../../../shared/git-actions'
import { DimWindowControls } from './DimWindowControls'

interface ConfirmOperationDialogProps {
    title: string
    description: string
    action: GitAction
    keepLabel: string
    confirmLabel: string
    onKeepGoing(): void
    onConfirm(): void
}

/** Asks before a step of a stopped operation that throws away what was changed since git stopped. */
export function ConfirmOperationDialog({
    title,
    description,
    action,
    keepLabel,
    confirmLabel,
    onKeepGoing,
    onConfirm
}: ConfirmOperationDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onKeepGoing()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">{title}</AlertDialog.Title>
                    <AlertDialog.Description>{description}</AlertDialog.Description>
                    <div className="command-box">{formatCommand(action.typedArguments)}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">{keepLabel}</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onConfirm}>
                            {confirmLabel}
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
