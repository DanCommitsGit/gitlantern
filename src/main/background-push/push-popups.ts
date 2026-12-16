import { BrowserWindow, ipcMain, nativeTheme, screen, type IpcMainInvokeEvent } from 'electron'
import { join } from 'node:path'
import { IPC_CHANNELS } from '../../shared/gitlantern-api'
import type { PushPopupContent } from '../../shared/push-outcome'
import { requireCount } from '../ipc-validation'
import { logError } from '../log'
import { isSameOrigin } from '../url-policy'

const WIDTH = 380
// The height until the page has measured what it shows.
const STARTING_HEIGHT = 160
const SCREEN_MARGIN = 16
const GAP_BETWEEN_POPUPS = 8

interface Popup {
    window: BrowserWindow
    content: PushPopupContent
    onOpen(): Promise<void>
}

export interface PushPopups {
    /** Opens a popup in the bottom right of the screen without taking focus. `onOpen` runs when Open GitLantern is clicked. */
    show(content: PushPopupContent, onOpen: () => Promise<void>): void
}

export function createPushPopups(rendererUrl: string): PushPopups {
    // By the id of each popup's webContents, oldest first.
    const popups = new Map<number, Popup>()

    function arrange(): void {
        const { workArea } = screen.getPrimaryDisplay()
        let bottom = workArea.y + workArea.height - SCREEN_MARGIN
        for (const { window } of popups.values()) {
            const { height } = window.getBounds()
            const top = Math.max(workArea.y, bottom - height)
            window.setPosition(workArea.x + workArea.width - WIDTH - SCREEN_MARGIN, top)
            bottom = top - GAP_BETWEEN_POPUPS
        }
    }

    function handle(channel: string, handler: (popup: Popup, ...values: unknown[]) => unknown): void {
        ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...values: unknown[]) => {
            const origin = event.senderFrame?.origin
            if (origin === undefined || !isSameOrigin(origin, rendererUrl)) {
                throw new Error('Rejected a message from another origin')
            }
            const popup = popups.get(event.sender.id)
            if (popup === undefined) throw new Error('Rejected a message from outside a push popup')
            return handler(popup, ...values)
        })
    }

    handle(IPC_CHANNELS.readPushPopup, (popup) => popup.content)
    handle(IPC_CHANNELS.fitPushPopup, ({ window }, height) => {
        window.setContentSize(WIDTH, Math.max(1, requireCount(height)))
        arrange()
        if (!window.isVisible()) window.showInactive()
    })
    handle(IPC_CHANNELS.closePushPopup, ({ window }) => window.destroy())
    handle(IPC_CHANNELS.openFromPushPopup, async (popup) => {
        popup.window.hide()
        // `onOpen`'s window must exist before the popup closes, or closing the last window quits the app.
        try {
            await popup.onOpen()
        } finally {
            if (!popup.window.isDestroyed()) popup.window.destroy()
        }
    })

    return {
        show(content, onOpen) {
            const window = new BrowserWindow({
                width: WIDTH,
                height: STARTING_HEIGHT,
                useContentSize: true,
                show: false,
                frame: false,
                resizable: false,
                minimizable: false,
                maximizable: false,
                fullscreenable: false,
                // A failure popup stays until it is answered, so it needs a taskbar button to be reached by keyboard.
                skipTaskbar: content.failure === null,
                alwaysOnTop: true,
                title: 'GitLantern',
                backgroundColor: nativeTheme.shouldUseDarkColors ? '#24241F' : '#FFFFFF',
                webPreferences: {
                    preload: join(__dirname, '../preload/index.js'),
                    sandbox: true
                }
            })
            const id = window.webContents.id
            popups.set(id, { window, content, onOpen })
            window.on('closed', () => {
                popups.delete(id)
                arrange()
            })
            window.loadURL(`${rendererUrl}/#push-popup`).catch((error: unknown) => {
                logError('Could not load the push popup', error)
                if (!window.isDestroyed()) window.destroy()
            })
        }
    }
}
