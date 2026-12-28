import { app, BrowserWindow, Menu, type BaseWindow } from 'electron'
import {
    appMenus,
    MENU_COMMAND_NAMES,
    MENU_COMMANDS,
    menuEntryId,
    TEXT_EDIT_COMMANDS,
    undoCommandOfKey,
    type AppAction,
    type MenuCommand,
    type MenuState
} from '../shared/app-menus'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { nextZoomPercent, type ZoomChange } from '../shared/zoom'
import { menuTemplate } from './app-menu-template'
import { hasDialogOpen } from './main-window'

export interface AppMenuControl {
    /** Records what `window`'s menu items show, replacing what it sent before. */
    setState(window: BrowserWindow, state: MenuState): void
    /** Makes the command items match the focused window: greyed out while it can't run them, checked as it says. */
    refresh(): void
    /** Runs the menu item with `id` in `window`, the way clicking it in the menu bar does. */
    runItem(id: string, window: BrowserWindow): void
}

function commandItemId(command: MenuCommand): string {
    return menuEntryId({ kind: 'command', command }) as string
}

// Replaces Electron's default menu, whose reload and DevTools keys shouldn't reach a packaged app.
export function setApplicationMenu(
    openNewWindow: () => void,
    runAppAction: (action: AppAction) => void
): AppMenuControl {
    // What each window's menu items show, by the id of its webContents.
    const menuStates = new Map<number, MenuState>()

    // No command runs while a dialog covers the window.
    function canRun(window: BrowserWindow, command: MenuCommand): boolean {
        return (
            !hasDialogOpen(window) &&
            (menuStates.get(window.webContents.id)?.runnable.includes(command) ?? false)
        )
    }

    // When the window can't undo or redo a git action, Undo and Redo act on the focused text field, if any.
    function runCommand(command: MenuCommand, window: BaseWindow | undefined): void {
        if (!(window instanceof BrowserWindow)) return
        if (canRun(window, command)) window.webContents.send(IPC_CHANNELS.menuCommand, command)
        else if (command === 'undo') window.webContents.undo()
        else if (command === 'redo') window.webContents.redo()
        // Electron flips a checkbox item's check mark on click, before the window has changed anything.
        refresh()
    }

    function zoom(change: ZoomChange, window: BaseWindow | undefined): void {
        if (!(window instanceof BrowserWindow)) return
        const percent = nextZoomPercent(Math.round(window.webContents.getZoomFactor() * 100), change)
        window.webContents.setZoomFactor(percent / 100)
        window.webContents.send(IPC_CHANNELS.zoomChanged, percent)
    }

    const menu = Menu.buildFromTemplate(
        menuTemplate(appMenus(process.platform, !app.isPackaged), {
            runCommand,
            openNewWindow,
            runAppAction,
            zoom
        })
    )
    Menu.setApplicationMenu(menu)

    function refresh(): void {
        const focusedWindow = BrowserWindow.getFocusedWindow()
        const state = focusedWindow === null ? undefined : menuStates.get(focusedWindow.webContents.id)
        for (const command of MENU_COMMAND_NAMES) {
            if (TEXT_EDIT_COMMANDS.includes(command)) continue
            const item = menu.getMenuItemById(commandItemId(command))
            if (item === null) continue
            item.enabled = focusedWindow !== null && canRun(focusedWindow, command)
            if (item.type === 'checkbox') item.checked = state?.checked.includes(command) ?? false
            // "&" marks a menu's access key, so "&&" shows a plain "&".
            const label = state?.labels[command]?.replaceAll('&', '&&') ?? MENU_COMMANDS[command].label
            if (item.label !== label) item.label = label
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
            menuStates.delete(windowId)
            refresh()
        })
    })

    return {
        setState: (window, state) => {
            menuStates.set(window.webContents.id, state)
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
