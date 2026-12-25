import { AlertDialog } from '@base-ui/react/alert-dialog'
import type { ReactNode } from 'react'
import { DimWindowControls } from './DimWindowControls'

interface ConfirmDiscardDialogProps {
    title: string
    // What would be lost.
    children?: ReactNode
    onDiscard(): void
    onKeepEditing(): void
}

/** Asks before unsaved changes are thrown away. Escape keeps editing. */
export function ConfirmDiscardDialog({
    title,
    children,
    onDiscard,
    onKeepEditing
}: ConfirmDiscardDialogProps): React.JSX.Element {
    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && onKeepEditing()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                {/* Also dims a dialog this one opens over. */}
                <AlertDialog.Backdrop className="dialog-backdrop" forceRender />
                <AlertDialog.Popup className="dialog">
                    <AlertDialog.Title className="text-title">{title}</AlertDialog.Title>
                    {children && <AlertDialog.Description>{children}</AlertDialog.Description>}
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
