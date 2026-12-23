import { app, BrowserWindow, dialog, type WebContents } from 'electron'
import { NOTIFICATION_SOURCES } from '../shared/notifications'
import { setRebaseListChanged } from './close-questions'
import { setDialogOpen } from './main-window'
import { RELOADED_AFTER_CRASH } from './notification-messages'
import type { Notifications } from './notifications'

const REPEAT_CRASH_MILLISECONDS = 60_000

/** Reloads a window whose process stops unexpectedly. If it stops again within a minute, asks whether to reload or close it. */
export function recoverFromCrashes(notifications: Notifications): void {
    const reloadedAt = new WeakMap<WebContents, number>()

    function reload(window: BrowserWindow): void {
        reloadedAt.set(window.webContents, Date.now())
        // A crash while an in-app dialog is open leaves the window controls tinted.
        setDialogOpen(window, false)
        // The crash also took the rebase list.
        setRebaseListChanged(window, false)
        window.webContents.reload()
    }

    async function askToReload(window: BrowserWindow): Promise<void> {
        const { response } = await dialog.showMessageBox(window, {
            type: 'error',
            message: 'GitLantern keeps crashing',
            buttons: ['Reload', 'Close window'],
            // Windows would otherwise show these as command links.
            noLink: true
        })
        if (response === 0) reload(window)
        else window.close()
    }

    app.on('render-process-gone', (_event, webContents, { reason }) => {
        if (reason === 'clean-exit') return
        const window = BrowserWindow.fromWebContents(webContents)
        if (window === null) return
        if (Date.now() - (reloadedAt.get(webContents) ?? -Infinity) < REPEAT_CRASH_MILLISECONDS) {
            void askToReload(window)
            return
        }
        reload(window)
        // raise() ignores a repeat, which would leave a dismissed banner hidden.
        notifications.resolve(NOTIFICATION_SOURCES.windowCrash, webContents.id)
        notifications.raise('warning', RELOADED_AFTER_CRASH, {
            action: 'open-logs',
            source: NOTIFICATION_SOURCES.windowCrash,
            windowId: webContents.id
        })
    })
}
