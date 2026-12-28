import { app, BrowserWindow, Menu, type BaseWindow } from 'electron'
import {
    appMenus,
    MENU_COMMAND_NAMES,
    menuEntryId,
    TEXT_EDIT_COMMANDS,
    undoCommandOfKey,
    type MenuCommand
} from '../shared/app-menus'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { nextZoomPercent, type ZoomChange } from '../shared/zoom'
import { menuTemplate } from './app-menu-template'
import { hasDialogOpen } from './main-window'

export interface AppMenuControl {
    /** Records the commands `window` can run right now, replacing the ones it sent before. */
    setRunnableCommands(window: BrowserWindow, commands: MenuCommand[]): void
    /** Greys out the command items the focused window can't run right now, and enables the rest. */
    refresh(): void
    /** Runs the menu item with `id` in `window`, the way clicking it in the menu bar does. */
    runItem(id: string, window: BrowserWindow): void
}

function commandItemId(command: MenuCommand): string {
    return menuEntryId({ kind: 'command', command }) as string
}

// Replaces Electron's default menu, whose reload and DevTools keys shouldn't reach a packaged app.
export function setApplicationMenu(openNewWindow: () => void): AppMenuControl {
    // The commands each window can run, by the id of its webContents.
    const runnableCommands = new Map<number, ReadonlySet<MenuCommand>>()

    // No command runs while a dialog covers the window.
    function canRun(window: BrowserWindow, command: MenuCommand): boolean {
        return !hasDialogOpen(window) && (runnableCommands.get(window.webContents.id)?.has(command) ?? false)
    }

    // When the window can't undo or redo a git action, Undo and Redo act on the focused text field, if any.
    function runCommand(command: MenuCommand, window: BaseWindow | undefined): void {
        if (!(window instanceof BrowserWindow)) return
        if (canRun(window, command)) window.webContents.send(IPC_CHANNELS.menuCommand, command)
        else if (command === 'undo') window.webContents.undo()
        else if (command === 'redo') window.webContents.redo()
    }

    function zoom(change: ZoomChange, window: BaseWindow | undefined): void {
        if (!(window instanceof BrowserWindow)) return
        const percent = nextZoomPercent(Math.round(window.webContents.getZoomFactor() * 100), change)
        window.webContents.setZoomFactor(percent / 100)
        window.webContents.send(IPC_CHANNELS.zoomChanged, percent)
    }

    const menu = Menu.buildFromTemplate(
        menuTemplate(appMenus(process.platform, !app.isPackaged), { runCommand, openNewWindow, zoom })
    )
    Menu.setApplicationMenu(menu)

    function refresh(): void {
        const focusedWindow = BrowserWindow.getFocusedWindow()
        for (const command of MENU_COMMAND_NAMES) {
            if (TEXT_EDIT_COMMANDS.includes(command)) continue
            const item = menu.getMenuItemById(commandItemId(command))
            if (item !== null) item.enabled = focusedWindow !== null && canRun(focusedWindow, command)
        }
    }

    app.on('browser-window-focus', refresh)
    app.on('browser-window-created', (_event, window) => {
        const windowId = window.webContents.id
        window.webContents.on('before-input-event', (event, input) => {
            const command = input.type === 'keyDown' ? undoCommandOfKey(input, process.platform) : null
            if (command === null) return
            event.preventDefault()
            runCommand(command, window)
        })
        window.on('closed', () => {
            runnableCommands.delete(windowId)
            refresh()
        })
    })

    return {
        setRunnableCommands: (window, commands) => {
            runnableCommands.set(window.webContents.id, new Set(commands))
            if (window.isFocused()) refresh()
        },
        refresh,
        runItem: (id, window) => {
            const command = MENU_COMMAND_NAMES.find((name) => commandItemId(name) === id)
            if (command !== undefined) {
                runCommand(command, window)
                return
            }
            const item = menu.getMenuItemById(id)
            if (item === null) throw new Error('Unknown menu item')
            item.click({}, window, window.webContents)
        }
    }
}
