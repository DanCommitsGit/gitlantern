import { Toast } from '@base-ui/react/toast'

// Separate from the messages at the bottom of the window, so neither moves the other while fading.
export const zoomPopupManager = Toast.createToastManager()

/** Shows the zoom percentage in the middle of the window for a moment. */
export function showZoomPopup(percent: number): void {
    // One id, so repeated zooming updates one popup and restarts the timer.
    zoomPopupManager.add({ id: 'zoom', description: `${percent}%` })
}
