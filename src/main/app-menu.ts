import { app, Menu, type MenuItemConstructorOptions } from 'electron'

// Replaces Electron's default menu, whose reload and DevTools keys shouldn't reach a packaged app.
export function setApplicationMenu(openNewWindow: () => void): void {
    const template: MenuItemConstructorOptions[] = [
        ...(process.platform === 'darwin' ? [{ role: 'appMenu' as const }] : []),
        {
            label: 'File',
            submenu: [
                { label: 'New window', accelerator: 'CommandOrControl+Shift+N', click: openNewWindow },
                { type: 'separator' },
                process.platform === 'darwin' ? { role: 'close' } : { role: 'quit' }
            ]
        },
        { role: 'editMenu' },
        {
            label: 'View',
            submenu: [
                ...(app.isPackaged
                    ? []
                    : ([
                          { role: 'reload' },
                          { role: 'toggleDevTools' },
                          { type: 'separator' }
                      ] as MenuItemConstructorOptions[])),
                { role: 'resetZoom' },
                { role: 'zoomIn' },
                // The zoomIn role is bound to Ctrl+Plus, which needs Shift on most layouts.
                { role: 'zoomIn', accelerator: 'CommandOrControl+=', visible: false },
                { role: 'zoomOut' },
                { type: 'separator' },
                { role: 'togglefullscreen' }
            ]
        },
        { role: 'windowMenu' }
    ]

    Menu.setApplicationMenu(Menu.buildFromTemplate(template))
}
