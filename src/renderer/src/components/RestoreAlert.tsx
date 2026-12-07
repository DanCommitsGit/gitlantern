import { AlertDialog } from '@base-ui/react/alert-dialog'
import { DimWindowControls } from './DimWindowControls'

interface RestoreAlertProps {
    title: string
    description: string
    // The command shown as you'd type it, or null when no git command runs.
    command: string | null
    buttonLabel: string
    onRestore(): void
    onCancel(): void
}

// Asks before throwing away unstaged changes.
export function RestoreAlert({
    title,
    description,
    command,
    buttonLabel,
    onRestore,
    onCancel
}: RestoreAlertProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title break-all">{title}</AlertDialog.Title>
                    <AlertDialog.Description>{description}</AlertDialog.Description>
                    {command !== null && <div className="command-box whitespace-pre-wrap">{command}</div>}
                    <div className="flex items-center justify-end gap-2">
                        <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                        <button className="button button-danger" type="button" onClick={onRestore}>
                            {buttonLabel}
                        </button>
                    </div>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
