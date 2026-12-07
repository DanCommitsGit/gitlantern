import { Toast } from '@base-ui/react/toast'
import { Info, X } from 'lucide-react'
import { toastManager } from '../toast'

const TOAST_SECONDS = 4

function ToastList(): React.JSX.Element[] {
    return Toast.useToastManager().toasts.map((toast) => (
        <Toast.Root
            key={toast.id}
            toast={toast}
            className="flex items-center gap-2 rounded-lg border border-line-strong bg-info-tint py-1 pr-1 pl-3 text-info shadow-popover transition-opacity duration-150 data-ending-style:opacity-0 data-limited:hidden data-starting-style:opacity-0"
        >
            <Info className="size-4 flex-none" role="img" aria-label="Info" />
            <Toast.Description className="min-w-0 flex-1 truncate" />
            <Toast.Close className="button button-quiet button-icon flex-none" aria-label="Dismiss">
                <X className="size-4" />
            </Toast.Close>
        </Toast.Root>
    ))
}

interface ToastsProps {
    // Raises the toasts above the command bar at the bottom of the window.
    aboveCommandBar: boolean
}

export function Toasts({ aboveCommandBar }: ToastsProps): React.JSX.Element {
    return (
        <Toast.Provider toastManager={toastManager} limit={1} timeout={TOAST_SECONDS * 1000}>
            <Toast.Portal>
                <Toast.Viewport
                    className={`fixed inset-x-0 mx-auto w-fit max-w-[min(560px,calc(100vw-32px))] ${aboveCommandBar ? 'bottom-12' : 'bottom-4'}`}
                >
                    <ToastList />
                </Toast.Viewport>
            </Toast.Portal>
        </Toast.Provider>
    )
}
