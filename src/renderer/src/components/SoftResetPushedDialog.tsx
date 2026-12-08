import { AlertDialog } from '@base-ui/react/alert-dialog'
import type { LastCommit } from '../../../shared/commit-options'
import { formatCommand, softResetLastCommitAction } from '../../../shared/git-actions'
import { DimWindowControls } from './DimWindowControls'

interface SoftResetPushedDialogProps {
    lastCommit: LastCommit & { pushedTo: string }
    onSoftReset(): void
    onCancel(): void
}

export function SoftResetPushedDialog({
    lastCommit,
    onSoftReset,
    onCancel
}: SoftResetPushedDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        Soft reset {lastCommit.shortHash}?
                    </AlertDialog.Title>
                    <AlertDialog.Description>
                        {lastCommit.shortHash} is already on {lastCommit.pushedTo}. Resetting it will mean a
                        force push.
                    </AlertDialog.Description>
                    <span className="command-box">
                        {formatCommand(softResetLastCommitAction().typedArguments)}
                    </span>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-primary" type="button" onClick={onSoftReset}>
                            Soft reset
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
