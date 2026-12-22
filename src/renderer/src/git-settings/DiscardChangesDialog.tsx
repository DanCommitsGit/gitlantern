import { AlertDialog } from '@base-ui/react/alert-dialog'
import { countOf } from '../../../shared/count-text'
import { DimWindowControls } from '../components/DimWindowControls'

export function DiscardChangesDialog({
    changeCount,
    onDiscard,
    onKeepEditing
}: {
    changeCount: number
    onDiscard(): void
    onKeepEditing(): void
}): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onKeepEditing()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Discard unsaved changes?</AlertDialog.Title>
                    <AlertDialog.Description>
                        {countOf(changeCount, 'change')} to System settings{' '}
                        {changeCount === 1 ? "hasn't" : "haven't"} been saved.
                    </AlertDialog.Description>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Keep editing</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onDiscard}>
                            Discard
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
