import { Toast } from '@base-ui/react/toast'

export const toastManager = Toast.createToastManager()

/** Shows a short message at the bottom of the window that goes away by itself. */
export function showToast(message: string): void {
    toastManager.add({ description: message })
}
