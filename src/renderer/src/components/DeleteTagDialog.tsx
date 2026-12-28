import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useState } from 'react'
import { deleteRemoteTagAction, deleteTagAction, formatCommand } from '../../../shared/git-actions'
import type { Tag } from '../../../shared/repository-types'
import { DimWindowControls } from './DimWindowControls'

interface DeleteTagDialogProps {
    tag: Tag
    // The remote the tag would also be deleted from, or null when the repository has none.
    remote: string | null
    onDelete(alsoFromRemote: boolean): void
    onCancel(): void
}

export function DeleteTagDialog({
    tag,
    remote,
    onDelete,
    onCancel
}: DeleteTagDialogProps): React.JSX.Element {
    const [alsoFromRemote, setAlsoFromRemote] = useState(remote !== null && tag.isOnRemote === true)
    const willDeleteRemote = remote !== null && alsoFromRemote
    const commands = [
        ...(willDeleteRemote ? [deleteRemoteTagAction(remote, tag.name)] : []),
        deleteTagAction(tag.name)
    ].map((action) => formatCommand(action.typedArguments))

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Delete tag {tag.name}?</AlertDialog.Title>
                    <div className="command-box whitespace-pre-wrap">{commands.join('\n')}</div>
                    {remote !== null && (
                        <label className="flex min-h-[1lh] items-center gap-2 text-ink-2">
                            <input
                                type="checkbox"
                                checked={alsoFromRemote}
                                onChange={(event) => setAlsoFromRemote(event.target.checked)}
                            />
                            <span className="centered-text wrap-anywhere">Also delete from {remote}</span>
                        </label>
                    )}
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button
                            className="button button-danger"
                            type="button"
                            onClick={() => onDelete(willDeleteRemote)}
                        >
                            Delete
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
