import { AlertDialog } from '@base-ui/react/alert-dialog'
import { dropAllStashesAction, formatCommand } from '../../../shared/git-actions'
import { DimWindowControls } from './DimWindowControls'

interface DropAllStashesDialogProps {
    stashCount: number
    onDrop(): void
    onCancel(): void
}

export function DropAllStashesDialog({
    stashCount,
    onDrop,
    onCancel
}: DropAllStashesDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">
                        {stashCount === 1 ? 'Drop 1 stash?' : `Drop all ${stashCount} stashes?`}
                    </AlertDialog.Title>
                    <p className="text-ink-2">The changes in every stash will be deleted.</p>
                    <div className="command-box">{formatCommand(dropAllStashesAction().typedArguments)}</div>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onDrop}>
                            Drop all
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
