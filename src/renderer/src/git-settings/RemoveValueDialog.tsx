import { AlertDialog } from '@base-ui/react/alert-dialog'
import { DimWindowControls } from '../components/DimWindowControls'
import { valueText } from './config-text'

interface RemoveValueDialogProps {
    name: string
    /** The value as it can be shown, with any credentials hidden. */
    value: string
    /** The file the value is removed from. */
    file: string | null
    onRemove(): void
    onCancel(): void
}

export function RemoveValueDialog({
    name,
    value,
    file,
    onRemove,
    onCancel
}: RemoveValueDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title break-all">Remove {name}?</AlertDialog.Title>
                    <p className="text-ink-2">
                        This takes the value{' '}
                        <span className="font-mono text-code break-all">{valueText(value)}</span> out of{' '}
                        <span className="font-mono text-code break-all">{file ?? 'its config file'}</span>.
                    </p>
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
