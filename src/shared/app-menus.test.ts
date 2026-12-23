import { describe, expect, it } from 'vitest'
import {
    appMenus,
    MENU_COMMAND_NAMES,
    menuEntryId,
    menuEntryText,
    searchableMenuItems,
    undoCommandOfKey,
    type MenuEntry
} from './app-menus'

const PLATFORMS = ['win32', 'darwin', 'linux']

function entriesOf(platform: string, isDevelopment = false): MenuEntry[] {
    return appMenus(platform, isDevelopment).flatMap((menu) => ('entries' in menu ? menu.entries : []))
}

describe('appMenus', () => {
    it.each(PLATFORMS)('shows each command once on %s', (platform) => {
        const commands = entriesOf(platform).flatMap((entry) =>
            entry.kind === 'command' && !entry.isHidden ? [entry.command] : []
        )
        expect(commands.toSorted()).toEqual(MENU_COMMAND_NAMES.toSorted())
    })

    it.each(PLATFORMS)('gives no two items the same key on %s', (platform) => {
        const keys = entriesOf(platform, true).flatMap((entry) => menuEntryText(entry).accelerator ?? [])
        expect(new Set(keys).size).toBe(keys.length)
    })

    it.each(PLATFORMS)('gives no two items the same id on %s', (platform) => {
        const ids = entriesOf(platform, true).flatMap((entry) => menuEntryId(entry) ?? [])
        expect(new Set(ids).size).toBe(ids.length)
    })

    it('lists Reload and Developer tools only in development', () => {
        const roles = (isDevelopment: boolean): string[] =>
            entriesOf('win32', isDevelopment).flatMap((entry) => (entry.kind === 'role' ? [entry.role] : []))
        expect(roles(true)).toEqual(expect.arrayContaining(['reload', 'toggleDevTools']))
        expect(roles(false)).not.toContain('reload')
        expect(roles(false)).not.toContain('toggleDevTools')
    })

    it('orders the menus File, Edit, View, Repository, Branch, Window', () => {
        expect(appMenus('win32', false).map((menu) => menu.label)).toEqual([
            'File',
            'Edit',
            'View',
            'Repository',
            'Branch',
            'Window'
        ])
    })

    it('lists every shown menu bar item in Search commands except Search commands and Services', () => {
        const items = searchableMenuItems('darwin')
        expect(items.find((item) => item.id === 'command:push')).toEqual({
            id: 'command:push',
            label: 'Push',
            accelerator: 'CommandOrControl+P',
            menuLabel: 'Repository',
            command: 'push'
        })
        expect(items.find((item) => item.id === 'role:zoomIn')?.command).toBeUndefined()
        const ids = items.map((item) => item.id)
        expect(ids).not.toContain('command:searchCommands')
        expect(ids).not.toContain('role:services')
        expect(ids).not.toContain('role:toggleDevTools')
        expect(new Set(ids).size).toBe(ids.length)
    })

    it('offers Interactive rebase… in Search commands, with no shortcut', () => {
        expect(searchableMenuItems('win32').find((item) => item.id === 'command:interactiveRebase')).toEqual({
            id: 'command:interactiveRebase',
            label: 'Interactive rebase…',
            accelerator: undefined,
            menuLabel: 'Branch',
            command: 'interactiveRebase'
        })
    })

    it('puts Settings in the app menu on macOS and in File elsewhere', () => {
        const menuWithSettings = (platform: string): string | undefined =>
            appMenus(platform, false).find(
                (menu) =>
                    'entries' in menu &&
                    menu.entries.some((entry) => entry.kind === 'command' && entry.command === 'settings')
            )?.label
        expect(menuWithSettings('darwin')).toBe('GitLantern')
        expect(menuWithSettings('win32')).toBe('File')
    })
})

describe('undoCommandOfKey', () => {
    const pressed = { key: 'z', control: true, shift: false, alt: false, meta: false }

    it('reads Ctrl+Z as Undo, and Ctrl+Shift+Z and Ctrl+Y as Redo', () => {
        expect(undoCommandOfKey(pressed, 'win32')).toBe('undo')
        expect(undoCommandOfKey({ ...pressed, key: 'Z', shift: true }, 'win32')).toBe('redo')
        expect(undoCommandOfKey({ ...pressed, key: 'y' }, 'linux')).toBe('redo')
    })

    it('leaves other keys, other modifiers and macOS alone', () => {
        expect(undoCommandOfKey({ ...pressed, key: 'x' }, 'win32')).toBeNull()
        expect(undoCommandOfKey({ ...pressed, alt: true }, 'win32')).toBeNull()
        expect(undoCommandOfKey({ ...pressed, control: false }, 'win32')).toBeNull()
        expect(undoCommandOfKey(pressed, 'darwin')).toBeNull()
    })
})
