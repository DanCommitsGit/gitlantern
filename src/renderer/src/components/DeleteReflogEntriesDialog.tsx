import { AlertDialog } from '@base-ui/react/alert-dialog'
import { deleteReflogEntriesAction, formatCommand } from '../../../shared/git-actions'
import type { ReflogMove, ReflogSource } from '../../../shared/reflog-types'
import { shortHashOf } from '../../../shared/short-hash'
import { moveTitle } from '../reflog-text'
import { DimWindowControls } from './DimWindowControls'

interface DeleteReflogEntriesDialogProps {
    source: ReflogSource
    move: ReflogMove
    onDelete(): void
    onCancel(): void
}

export function DeleteReflogEntriesDialog({
    source,
    move,
    onDelete,
    onCancel
}: DeleteReflogEntriesDialogProps): React.JSX.Element {
    const action = deleteReflogEntriesAction(
        source,
        move.entries.map(({ position }) => position)
    )
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Delete from the reflog?</AlertDialog.Title>
                    <p className="wrap-anywhere text-ink-2">{moveTitle(move)}</p>
                    <p className="text-ink-2">
                        If nothing else leads to {shortHashOf(move.commit.hash)}, you won&apos;t be able to
                        get the commit back. Undo can&apos;t restore a deleted entry.
                    </p>
                    <div className="command-box">{formatCommand(action.typedArguments)}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onDelete}>
                            Delete
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
