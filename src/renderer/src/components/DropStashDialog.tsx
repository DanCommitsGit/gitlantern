import { AlertDialog } from '@base-ui/react/alert-dialog'
import { dropStashAction, formatCommand, stashNameOf } from '../../../shared/git-actions'
import type { Stash } from '../../../shared/repository-types'
import { DimWindowControls } from './DimWindowControls'

interface DropStashDialogProps {
    stash: Stash
    onDrop(): void
    onCancel(): void
}

export function DropStashDialog({ stash, onDrop, onCancel }: DropStashDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        Drop {stashNameOf(stash.index)}?
                    </AlertDialog.Title>
                    <p className="text-ink-2">
                        {stash.message}
                        {stash.branchName !== null && ` (made on ${stash.branchName})`}
                    </p>
                    <p className="text-ink-2">The changes in this stash will be deleted.</p>
                    <div className="command-box">
                        {formatCommand(dropStashAction(stash.index).typedArguments)}
                    </div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onDrop}>
                            Drop
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
