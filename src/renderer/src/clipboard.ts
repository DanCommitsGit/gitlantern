import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'
import { showToast } from './toast'

/** Copies text and shows "Copied <copiedWhat>" (the text itself by default), or an error notification when copying fails. */
export function copyText(text: string, copiedWhat: string = text): void {
    window.api.copyText(text).then(
        () => showToast(`Copied ${copiedWhat}`),
        (error: unknown) => raiseNotification('error', errorMessage(error))
    )
}
