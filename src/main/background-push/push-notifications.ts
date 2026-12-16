import { Notification, shell } from 'electron'
import { logError } from '../log'

// How long to wait for the system to say whether it showed a notification.
const ANSWER_MILLISECONDS = 5_000
// Not every system says when a notification leaves the screen.
const ON_SCREEN_MILLISECONDS = 10_000

// A notification that is garbage collected stops emitting click.
const shownNotifications = new Set<Notification>()

interface Handlers {
    onShown?(): void
    onClick?(): void
    /** The notification was clicked, closed or has been up for ON_SCREEN_MILLISECONDS. */
    onDone?(): void
    onFailed(): void
}

export function showNotification(title: string, body: string, handlers: Handlers): void {
    if (!Notification.isSupported()) {
        handlers.onFailed()
        return
    }

    const notification = new Notification({ title, body })
    shownNotifications.add(notification)

    let timer = setTimeout(fail, ANSWER_MILLISECONDS)
    let isSettled = false

    function settle(finish: (() => void) | undefined): void {
        clearTimeout(timer)
        if (isSettled) return
        isSettled = true
        finish?.()
    }

    function fail(): void {
        shownNotifications.delete(notification)
        settle(handlers.onFailed)
    }

    notification.once('show', () => {
        clearTimeout(timer)
        if (isSettled) return
        handlers.onShown?.()
        timer = setTimeout(() => settle(handlers.onDone), ON_SCREEN_MILLISECONDS)
    })
    notification.once('failed', (_event, error) => {
        logError('Could not show a notification', error)
        fail()
    })
    notification.once('close', () => settle(handlers.onDone))
    notification.on('click', () => {
        shownNotifications.delete(notification)
        // Also runs after onDone, for a notification clicked later from the system's list.
        handlers.onClick?.()
        settle(handlers.onDone)
    })
    notification.show()
}

/** Resolves to false unless the system confirms it showed the notification. */
export function showTestNotification(): Promise<boolean> {
    return new Promise((resolve) => {
        showNotification('GitLantern', 'Notifications from GitLantern look like this.', {
            onShown: () => resolve(true),
            onFailed: () => resolve(false)
        })
    })
}

export async function openNotificationSettings(): Promise<void> {
    if (process.platform !== 'win32') throw new Error('Only Windows has a link to notification settings')
    await shell.openExternal('ms-settings:notifications')
}
