/**
 * Actions the app menus run in the focused window. A component that can run one right now registers it with
 * `useMenuCommand`. Otherwise the command's item is greyed out.
 */
export const MENU_COMMANDS = {
    switchRepository: { label: 'Switch repository…', accelerator: 'CommandOrControl+O' },
    closeRepository: { label: 'Close repository', accelerator: 'CommandOrControl+W' },
    settings: { label: 'Settings…', accelerator: 'CommandOrControl+,' },
    searchCommands: { label: 'Search commands…', accelerator: 'CommandOrControl+Shift+P' },
    showChanges: { label: 'Changes', accelerator: 'CommandOrControl+1' },
    showHistory: { label: 'History', accelerator: 'CommandOrControl+2' },
    fetch: { label: 'Fetch', accelerator: 'CommandOrControl+Shift+F' },
    pull: { label: 'Pull', accelerator: 'CommandOrControl+Shift+L' },
    push: { label: 'Push', accelerator: 'CommandOrControl+P' },
    switchBranch: { label: 'Switch branch…', accelerator: 'CommandOrControl+B' },
    newBranch: { label: 'New branch…', accelerator: 'CommandOrControl+Shift+B' },
    newTag: { label: 'New tag…', accelerator: 'CommandOrControl+Shift+T' }
} as const satisfies Record<string, { label: string; accelerator: string }>

export type MenuCommand = keyof typeof MENU_COMMANDS

export const MENU_COMMAND_NAMES = Object.keys(MENU_COMMANDS) as MenuCommand[]

/** Electron menu roles the app menus use. */
export type MenuRole =
    | 'undo'
    | 'redo'
    | 'cut'
    | 'copy'
    | 'paste'
    | 'selectAll'
    | 'reload'
    | 'toggleDevTools'
    | 'resetZoom'
    | 'zoomIn'
    | 'zoomOut'
    | 'togglefullscreen'
    | 'minimize'
    | 'close'
    | 'quit'
    | 'about'
    | 'services'
    | 'hide'
    | 'hideOthers'
    | 'unhide'

export type MenuEntry =
    | { kind: 'command'; command: MenuCommand }
    // Opens a window on the welcome screen. It runs in the main process, so it works with no window open.
    | { kind: 'new-window'; label: string; accelerator: string }
    | {
          kind: 'role'
          role: MenuRole
          label: string
          accelerator?: string
          // An extra key for an item shown elsewhere. This entry stays hidden.
          isHidden?: boolean
          // The system handles the key itself, so the app only shows it.
          isSystemKey?: boolean
      }
    | { kind: 'separator' }

export type AppMenu =
    | { label: string; entries: MenuEntry[] }
    // macOS's own Window menu, which lists the open windows.
    | { label: string; role: 'windowMenu' }

const SEPARATOR: MenuEntry = { kind: 'separator' }

function command(name: MenuCommand): MenuEntry {
    return { kind: 'command', command: name }
}

function role(name: MenuRole, label: string, accelerator?: string): MenuEntry {
    return { kind: 'role', role: name, label, accelerator }
}

/** The menus of the menu bar, in order. Reload and Developer tools are listed only when `isDevelopment` is true. */
export function appMenus(platform: string, isDevelopment: boolean): AppMenu[] {
    const isMac = platform === 'darwin'
    const newWindow: MenuEntry = {
        kind: 'new-window',
        label: 'New window',
        accelerator: 'CommandOrControl+Shift+N'
    }
    const repositoryEntries = [newWindow, command('switchRepository'), command('closeRepository')]
    // Close repository takes Ctrl+W, so Close window uses Alt+F4, or Cmd+Shift+W on macOS.
    const closeWindow: MenuEntry = isMac
        ? role('close', 'Close window', 'CommandOrControl+Shift+W')
        : { kind: 'role', role: 'close', label: 'Close window', accelerator: 'Alt+F4', isSystemKey: true }

    const appMenu: AppMenu[] = isMac
        ? [
              {
                  label: 'GitLantern',
                  entries: [
                      role('about', 'About GitLantern'),
                      SEPARATOR,
                      command('settings'),
                      SEPARATOR,
                      role('services', 'Services'),
                      SEPARATOR,
                      role('hide', 'Hide GitLantern', 'Command+H'),
                      role('hideOthers', 'Hide others', 'Command+Alt+H'),
                      role('unhide', 'Show all'),
                      SEPARATOR,
                      role('quit', 'Quit GitLantern', 'Command+Q')
                  ]
              }
          ]
        : []
    const fileMenu: AppMenu = {
        label: 'File',
        entries: isMac
            ? [...repositoryEntries, SEPARATOR, closeWindow]
            : [
                  ...repositoryEntries,
                  SEPARATOR,
                  command('settings'),
                  SEPARATOR,
                  platform === 'win32' ? role('quit', 'Exit') : role('quit', 'Quit', 'Control+Q')
              ]
    }
    const editMenu: AppMenu = {
        label: 'Edit',
        entries: [
            role('undo', 'Undo', 'CommandOrControl+Z'),
            role('redo', 'Redo', platform === 'win32' ? 'Control+Y' : 'Shift+CommandOrControl+Z'),
            SEPARATOR,
            role('cut', 'Cut', 'CommandOrControl+X'),
            role('copy', 'Copy', 'CommandOrControl+C'),
            role('paste', 'Paste', 'CommandOrControl+V'),
            role('selectAll', 'Select all', 'CommandOrControl+A')
        ]
    }
    const viewMenu: AppMenu = {
        label: 'View',
        entries: [
            command('searchCommands'),
            SEPARATOR,
            command('showChanges'),
            command('showHistory'),
            SEPARATOR,
            ...(isDevelopment
                ? [
                      role('reload', 'Reload', 'CommandOrControl+R'),
                      role('toggleDevTools', 'Developer tools', isMac ? 'Alt+Command+I' : 'Control+Shift+I'),
                      SEPARATOR
                  ]
                : []),
            role('resetZoom', 'Actual size', 'CommandOrControl+0'),
            role('zoomIn', 'Zoom in', 'CommandOrControl+Plus'),
            // Ctrl+Plus needs Shift on most layouts.
            {
                kind: 'role',
                role: 'zoomIn',
                label: 'Zoom in',
                accelerator: 'CommandOrControl+=',
                isHidden: true
            },
            role('zoomOut', 'Zoom out', 'CommandOrControl+-'),
            SEPARATOR,
            role('togglefullscreen', 'Full screen', isMac ? 'Control+Command+F' : 'F11')
        ]
    }
    const repositoryMenu: AppMenu = {
        label: 'Repository',
        entries: [command('fetch'), command('pull'), command('push')]
    }
    const branchMenu: AppMenu = {
        label: 'Branch',
        entries: [command('switchBranch'), command('newBranch'), SEPARATOR, command('newTag')]
    }
    const windowMenu: AppMenu = isMac
        ? { label: 'Window', role: 'windowMenu' }
        : {
              label: 'Window',
              entries: [role('minimize', 'Minimize'), closeWindow]
          }

    return [...appMenu, fileMenu, editMenu, viewMenu, repositoryMenu, branchMenu, windowMenu]
}

/** The id of an entry's menu item, which `runMenuItem` takes. Hidden entries and separators have none. */
export function menuEntryId(entry: MenuEntry): string | null {
    switch (entry.kind) {
        case 'command':
            return `command:${entry.command}`
        case 'new-window':
            return 'new-window'
        case 'role':
            return entry.isHidden ? null : `role:${entry.role}`
        case 'separator':
            return null
    }
}

export interface SearchableMenuItem {
    id: string
    label: string
    accelerator: string | undefined
    // The menu bar menu the item is in, such as "Repository".
    menuLabel: string
    // Set for items that only run while the window can run this command.
    command: MenuCommand | undefined
}

/** The menu bar items that Search commands lists, in menu bar order. */
export function searchableMenuItems(platform: string): SearchableMenuItem[] {
    return appMenus(platform, false).flatMap((menu) =>
        'entries' in menu
            ? menu.entries.flatMap((entry) => {
                  const id = menuEntryId(entry)
                  // Services is a submenu, and Search commands is already open.
                  if (id === null || id === 'role:services' || id === 'command:searchCommands') return []
                  const command = entry.kind === 'command' ? entry.command : undefined
                  return [{ id, ...menuEntryText(entry), menuLabel: menu.label, command }]
              })
            : []
    )
}

/** The label and shortcut an entry shows. */
export function menuEntryText(entry: MenuEntry): { label: string; accelerator: string | undefined } {
    if (entry.kind === 'command') return MENU_COMMANDS[entry.command]
    if (entry.kind === 'separator') return { label: '', accelerator: undefined }
    return { label: entry.label, accelerator: entry.accelerator }
}
