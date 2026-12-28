import type { BaseWindow, MenuItemConstructorOptions } from 'electron'
import { describe, expect, it, vi } from 'vitest'
import { appMenus } from '../shared/app-menus'
import { menuTemplate } from './app-menu-template'

function itemsOf(template: MenuItemConstructorOptions[]): MenuItemConstructorOptions[] {
    return template.flatMap((menu) => (Array.isArray(menu.submenu) ? menu.submenu : []))
}

function setUp(platform = 'win32'): {
    items: MenuItemConstructorOptions[]
    runCommand: ReturnType<typeof vi.fn>
    openNewWindow: ReturnType<typeof vi.fn>
    runAppAction: ReturnType<typeof vi.fn>
    zoom: ReturnType<typeof vi.fn>
} {
    const runCommand = vi.fn()
    const openNewWindow = vi.fn()
    const runAppAction = vi.fn()
    const zoom = vi.fn()
    const actions = { runCommand, openNewWindow, runAppAction, zoom }
    const items = itemsOf(menuTemplate(appMenus(platform, false), actions))
    return { items, ...actions }
}

function click(item: MenuItemConstructorOptions | undefined, window?: BaseWindow): void {
    item?.click?.({} as never, window, {} as never)
}

describe('menuTemplate', () => {
    it('starts every command item disabled, except Undo and Redo, which also undo typing', () => {
        const commandItems = setUp().items.filter((item) => item.id?.startsWith('command:'))
        expect(commandItems).not.toHaveLength(0)
        const enabledIds = commandItems.filter((item) => item.enabled !== false).map((item) => item.id)
        expect(enabledIds).toEqual(['command:undo', 'command:redo'])
    })

    it('gives Command bar a check mark', () => {
        expect(setUp().items.find((item) => item.id === 'command:commandBar')?.type).toBe('checkbox')
    })

    it('runs a command item in the window it was clicked in', () => {
        const { items, runCommand } = setUp()
        const window = { id: 3 } as BaseWindow
        click(
            items.find((item) => item.id === 'command:fetch'),
            window
        )
        expect(runCommand).toHaveBeenCalledWith('fetch', window)
    })

    it('shows each command with its label and key', () => {
        expect(setUp().items.find((item) => item.id === 'command:push')).toMatchObject({
            label: 'Push',
            accelerator: 'CommandOrControl+P'
        })
    })

    it('opens a window from New window', () => {
        const { items, openNewWindow } = setUp()
        click(items.find((item) => item.id === 'new-window'))
        expect(openNewWindow).toHaveBeenCalledOnce()
    })

    it('runs a Help item in the main process', () => {
        const { items, runAppAction } = setUp()
        click(items.find((item) => item.id === 'app:reportProblem'))
        expect(runAppAction).toHaveBeenCalledWith('reportProblem')
    })

    it('hides the second Zoom in key', () => {
        const zoomItems = setUp().items.filter((item) => item.label === 'Zoom in')
        expect(zoomItems.map((item) => [item.accelerator, item.visible])).toEqual([
            ['CommandOrControl+Plus', true],
            ['CommandOrControl+=', false]
        ])
    })

    it('zooms the window a zoom item was clicked in', () => {
        const { items, zoom } = setUp()
        const window = { id: 3 } as BaseWindow
        click(
            items.find((item) => item.id === 'zoom:out'),
            window
        )
        expect(zoom).toHaveBeenCalledWith('out', window)
    })

    it("leaves Alt+F4 to Windows and doesn't give Close window Ctrl+W", () => {
        const closeItems = setUp().items.filter((item) => item.role === 'close')
        expect(closeItems.length).toBeGreaterThan(0)
        for (const item of closeItems) {
            expect(item).toMatchObject({ accelerator: 'Alt+F4', registerAccelerator: false })
        }
    })

    it("uses macOS's own Window menu", () => {
        const template = menuTemplate(appMenus('darwin', false), {
            runCommand: vi.fn(),
            openNewWindow: vi.fn(),
            runAppAction: vi.fn(),
            zoom: vi.fn()
        })
        expect(template.at(-2)).toEqual({ label: 'Window', role: 'windowMenu' })
        expect(template.at(-1)?.role).toBe('help')
    })
})
