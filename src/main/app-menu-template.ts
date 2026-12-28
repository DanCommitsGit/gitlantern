import type { BaseWindow, MenuItemConstructorOptions } from 'electron'
import {
    menuEntryId,
    menuEntryText,
    TEXT_EDIT_COMMANDS,
    type AppAction,
    type AppMenu,
    type MenuCommand,
    type MenuEntry
} from '../shared/app-menus'
import type { ZoomChange } from '../shared/zoom'

export interface MenuActions {
    /** Runs `command` in `window`, the focused window, which is undefined when no window has focus. */
    runCommand(command: MenuCommand, window: BaseWindow | undefined): void
    openNewWindow(): void
    runAppAction(action: AppAction): void
    zoom(change: ZoomChange, window: BaseWindow | undefined): void
}

function itemOf(entry: MenuEntry, actions: MenuActions): MenuItemConstructorOptions {
    const id = menuEntryId(entry) ?? undefined
    const { label, accelerator } = menuEntryText(entry)
    switch (entry.kind) {
        case 'separator':
            return { type: 'separator' }
        case 'command':
            // Enabled once the focused window says it can run the command. Undo and Redo also act on text, so they
            // stay enabled.
            return {
                id,
                label,
                accelerator,
                type: entry.isCheckbox ? 'checkbox' : 'normal',
                visible: !entry.isHidden,
                enabled: TEXT_EDIT_COMMANDS.includes(entry.command),
                click: (_item, window) => actions.runCommand(entry.command, window)
            }
        case 'new-window':
            return { id, label, accelerator, click: () => actions.openNewWindow() }
        case 'app':
            return { id, label, click: () => actions.runAppAction(entry.action) }
        case 'zoom':
            return {
                id,
                label,
                accelerator,
                visible: !entry.isHidden,
                click: (_item, window) => actions.zoom(entry.change, window)
            }
        case 'role':
            return {
                id,
                role: entry.role,
                label,
                accelerator,
                visible: !entry.isHidden,
                registerAccelerator: !entry.isSystemKey
            }
    }
}

/** The Electron template for `menus`. Each command item starts disabled, except Undo and Redo. */
export function menuTemplate(menus: AppMenu[], actions: MenuActions): MenuItemConstructorOptions[] {
    return menus.map((menu) =>
        'entries' in menu
            ? {
                  label: menu.label,
                  role: menu.role,
                  submenu: menu.entries.map((entry) => itemOf(entry, actions))
              }
            : { label: menu.label, role: menu.role }
    )
}
