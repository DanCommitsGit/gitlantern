import { MAX_NOTIFICATIONS, type Notification, type Severity } from '../shared/notifications'

// windowId is the id of the webContents of the window the notification belongs to, or null when every window shows it.
type StoredNotification = Notification & { windowId: number | null }

export interface Notifications {
    /** The notifications the window with this webContents id shows, oldest first. Null lists only those every window shows. */
    list(windowId?: number | null): Notification[]
    /**
     * With a source, replaces the window's earlier notification from that source, or does nothing if its severity
     * and message are the same. Without a source, replaces an earlier one with the same severity and message.
     * Without a windowId, every window shows it.
     */
    raise(
        severity: Severity,
        message: string,
        options?: Pick<Notification, 'action' | 'source'> & { windowId?: number | null }
    ): void
    /** Removes the window's notifications with this source. */
    resolve(source: string, windowId?: number | null): void
    dismiss(id: number): void
    /** Hides the banner and keeps the notification in the list. */
    dismissBanner(id: number): void
    /** Removes every notification the window shows. */
    dismissAll(windowId?: number | null): void
    /** Removes the notifications of a window that closed. */
    removeWindow(windowId: number): void
}

function withoutWindowId({ windowId, ...notification }: StoredNotification): Notification {
    void windowId
    return notification
}

/** The notifications the windows show. `onChange` runs after each change. */
export function createNotifications(onChange: () => void, now: () => number = Date.now): Notifications {
    let raised: StoredNotification[] = []
    let nextId = 1

    function replaceAll(next: StoredNotification[]): void {
        raised = next
        onChange()
    }

    const isShownIn =
        (windowId: number | null) =>
        (notification: StoredNotification): boolean =>
            notification.windowId === null || notification.windowId === windowId

    return {
        list: (windowId = null) => raised.filter(isShownIn(windowId)).map(withoutWindowId),
        raise: (severity, message, { action, source, windowId = null } = {}) => {
            const isRepeat = (other: StoredNotification): boolean =>
                other.severity === severity && other.message === message
            const isReplaced = (other: StoredNotification): boolean =>
                other.windowId === windowId &&
                (source === undefined ? isRepeat(other) : other.source === source)
            if (source !== undefined && raised.some((other) => isReplaced(other) && isRepeat(other))) return

            const notification: StoredNotification = {
                id: nextId++,
                severity,
                message,
                ...(action === undefined ? {} : { action }),
                ...(source === undefined ? {} : { source }),
                raisedAt: now(),
                isBannerDismissed: false,
                windowId
            }
            replaceAll(
                [...raised.filter((other) => !isReplaced(other)), notification].slice(-MAX_NOTIFICATIONS)
            )
        },
        resolve: (source, windowId = null) => {
            const isResolved = (notification: StoredNotification): boolean =>
                notification.source === source && notification.windowId === windowId
            if (!raised.some(isResolved)) return
            replaceAll(raised.filter((notification) => !isResolved(notification)))
        },
        dismiss: (id) => {
            if (!raised.some((notification) => notification.id === id)) return
            replaceAll(raised.filter((notification) => notification.id !== id))
        },
        dismissBanner: (id) => {
            if (!raised.some((notification) => notification.id === id && !notification.isBannerDismissed)) {
                return
            }
            replaceAll(
                raised.map((notification) =>
                    notification.id === id ? { ...notification, isBannerDismissed: true } : notification
                )
            )
        },
        dismissAll: (windowId = null) => {
            const isShown = isShownIn(windowId)
            if (!raised.some(isShown)) return
            replaceAll(raised.filter((notification) => !isShown(notification)))
        },
        removeWindow: (windowId) => {
            if (!raised.some((notification) => notification.windowId === windowId)) return
            replaceAll(raised.filter((notification) => notification.windowId !== windowId))
        }
    }
}
