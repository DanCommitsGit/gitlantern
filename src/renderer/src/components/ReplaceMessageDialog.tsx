import { AlertDialog } from '@base-ui/react/alert-dialog'
import { DimWindowControls } from './DimWindowControls'

interface ReplaceMessageDialogProps {
    // What the summary and description would be replaced by, such as "the template".
    replacementName: string
    onReplace(): void
    onCancel(): void
}

export function ReplaceMessageDialog({
    replacementName,
    onReplace,
    onCancel
}: ReplaceMessageDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">Replace the commit message?</AlertDialog.Title>
                    <p className="text-ink-2">
                        Your summary and description will be replaced by {replacementName}.
                    </p>
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-primary" type="button" onClick={onReplace}>
                            Replace
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
