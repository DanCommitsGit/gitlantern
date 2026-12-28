import { Toast } from '@base-ui/react/toast'
import { zoomPopupManager } from '../zoom-popup'

const ZOOM_POPUP_MILLISECONDS = 1500

function ZoomPercentage(): React.JSX.Element[] {
    return Toast.useToastManager().toasts.map((toast) => (
        <Toast.Root key={toast.id} toast={toast} className="toast-card px-4 py-2">
            <Toast.Description />
        </Toast.Root>
    ))
}

export function ZoomPopup(): React.JSX.Element {
    return (
        <Toast.Provider toastManager={zoomPopupManager} timeout={ZOOM_POPUP_MILLISECONDS}>
            <Toast.Portal>
                {/* Above any dialog, because zoom works while one is open. Clicks pass through the popup. */}
                <Toast.Viewport className="pointer-events-none fixed inset-0 z-10 m-auto size-fit">
                    <ZoomPercentage />
                </Toast.Viewport>
            </Toast.Portal>
        </Toast.Provider>
    )
}
