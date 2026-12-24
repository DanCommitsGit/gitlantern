import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useRef, type ComponentProps, type ReactNode } from 'react'
import { DimWindowControls } from './DimWindowControls'

interface RewriteDialogFrameProps extends ComponentProps<'form'> {
    title: string
    // Between the title and the failure; scrolls when the window is short.
    children: ReactNode
    // The button that submits the form.
    submitButton: ReactNode
    failure: string | null
    isRunning: boolean
    onCancel(): void
    // Set where pressing Enter as soon as the dialog opens mustn't run the rewrite.
    focusesCancel?: boolean
}

/** The dialog around a rewrite of commits. It can't be closed while the rewrite runs. */
export function RewriteDialogFrame({
    title,
    children,
    submitButton,
    failure,
    isRunning,
    onCancel,
    focusesCancel = false,
    ...formProps
}: RewriteDialogFrameProps): React.JSX.Element {
    const cancelButton = useRef<HTMLButtonElement>(null)

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && !isRunning && onCancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup className="dialog" initialFocus={focusesCancel ? cancelButton : undefined}>
                    <form className="flex min-h-0 flex-col gap-3.5" {...formProps}>
                        <AlertDialog.Title className="text-title">{title}</AlertDialog.Title>
                        <div className="flex min-h-0 flex-col gap-3.5 overflow-auto p-0.5">{children}</div>
                        {failure !== null && (
                            <div
                                className="banner banner-danger max-h-32 flex-none overflow-auto"
                                role="alert"
                            >
                                {failure}
                            </div>
                        )}
                        <div className="flex flex-none items-center justify-end gap-2">
                            <AlertDialog.Close ref={cancelButton} className="button" disabled={isRunning}>
                                Cancel
                            </AlertDialog.Close>
                            {submitButton}
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
