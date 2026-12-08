import { AlertDialog } from '@base-ui/react/alert-dialog'
import { formatCommand, removeRemoteAction } from '../../../shared/git-actions'
import type { Remote } from '../../../shared/repository-types'
import { removedRemoteText } from '../remote-text'
import { DimWindowControls } from './DimWindowControls'

interface RemoveRemoteDialogProps {
    remote: Remote
    onRemove(): void
    onCancel(): void
}

export function RemoveRemoteDialog({
    remote,
    onRemove,
    onCancel
}: RemoveRemoteDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Remove remote {remote.name}?</AlertDialog.Title>
                    {removedRemoteText(remote).map((sentence) => (
                        <p key={sentence} className="text-ink-2">
                            {sentence}
                        </p>
                    ))}
                    <div className="command-box">
                        {formatCommand(removeRemoteAction(remote.name).typedArguments)}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onRemove}>
                            Remove
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
