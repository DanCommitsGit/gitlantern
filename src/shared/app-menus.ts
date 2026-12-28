import type { ZoomChange } from './zoom'

/**
 * Actions the app menus run in the focused window. A component that can run one right now registers it with
 * `useMenuCommand`. Otherwise the command's item is greyed out.
 */
export const MENU_COMMANDS = {
    switchRepository: {
        label: 'Open recent…',
        accelerator: 'CommandOrControl+O',
        searchWords: ['switch repository', 'change repository', 'projects']
    },
    openRepository: { label: 'Open repository…', searchWords: ['add existing folder'] },
    createRepository: { label: 'Create repository…', searchWords: ['git init', 'new repository'] },
    cloneRepository: { label: 'Clone repository…' },
    closeRepository: {
        label: 'Close repository',
        accelerator: 'CommandOrControl+W',
        searchWords: ['welcome screen']
    },
    settings: {
        label: 'Settings…',
        accelerator: 'CommandOrControl+,',
        searchWords: ['preferences', 'options', 'configuration', 'theme', 'dark mode']
    },
    searchCommands: { label: 'Search commands…', accelerator: 'CommandOrControl+Shift+P' },
    showChanges: {
        label: 'Changes',
        accelerator: 'CommandOrControl+1',
        searchWords: ['staging', 'unstaged files', 'modified files', 'diff', 'working tree']
    },
    showHistory: {
        label: 'History',
        accelerator: 'CommandOrControl+2',
        searchWords: ['log', 'commits', 'graph', 'timeline']
    },
    showReflog: { label: 'Reflog', accelerator: 'CommandOrControl+3', searchWords: ['recover lost commits'] },
    commandBar: { label: 'Command bar', searchWords: ['last command', 'history of commands', 'status bar'] },
    fetch: { label: 'Fetch', accelerator: 'CommandOrControl+Shift+F', searchWords: ['sync', 'download'] },
    pull: {
        label: 'Pull',
        accelerator: 'CommandOrControl+Shift+L',
        searchWords: ['sync', 'download', 'update', 'get latest']
    },
    push: { label: 'Push', accelerator: 'CommandOrControl+P', searchWords: ['sync', 'upload', 'publish'] },
    switchBranch: {
        label: 'Switch branch…',
        accelerator: 'CommandOrControl+B',
        searchWords: ['checkout', 'check out', 'change branch']
    },
    newBranch: {
        label: 'New branch…',
        accelerator: 'CommandOrControl+Shift+B',
        searchWords: ['create branch', 'add branch']
    },
    renameBranch: { label: 'Rename branch…' },
    deleteBranch: { label: 'Delete branch…' },
    mergeBranch: { label: 'Merge into current branch…' },
    squashBranch: { label: 'Squash into current branch…' },
    rebaseBranch: { label: 'Rebase current branch…' },
    compareBranch: { label: 'Compare current branch…' },
    newTag: {
        label: 'New tag…',
        accelerator: 'CommandOrControl+Shift+T',
        searchWords: ['create tag', 'add tag', 'release']
    },
    interactiveRebase: {
        label: 'Interactive rebase…',
        searchWords: ['reorder commits', 'reword', 'squash commits', 'fixup', 'drop commits', 'edit history']
    },
    checkForUpdates: { label: 'Check for updates…', searchWords: ['upgrade', 'latest version'] },
    about: { label: 'About GitLantern', searchWords: ['version'] },
    typeGitCommand: { label: 'Type a git command…', accelerator: 'Control+`' },
    addRemote: { label: 'Add remote…' },
    stash: {
        label: 'Stash changes…',
        accelerator: 'CommandOrControl+Shift+S',
        searchWords: ['new stash', 'shelve', 'save for later', 'set aside']
    },
    viewOnWeb: { label: 'View on the web', searchWords: ['open in browser', 'website', 'open remote'] },
    openInEditor: { label: 'Open in editor…', searchWords: ['ide', 'external editor'] },
    openFolder: {
        label: 'Open folder',
        accelerator: 'CommandOrControl+Shift+O',
        searchWords: ['explorer', 'finder', 'file manager', 'reveal', 'directory']
    },
    gitSettings: { label: 'Git settings…', searchWords: ['gitconfig', 'configuration'] },
    find: { label: 'Find', accelerator: 'CommandOrControl+F' },
    undo: { label: 'Undo', accelerator: 'CommandOrControl+Z', searchWords: ['go back'] },
    redo: { label: 'Redo', accelerator: 'Shift+CommandOrControl+Z' }
} as const satisfies Record<string, { label: string; accelerator?: string; searchWords?: readonly string[] }>

export type MenuCommand = keyof typeof MENU_COMMANDS

export const MENU_COMMAND_NAMES = Object.keys(MENU_COMMANDS) as MenuCommand[]

/** What a window tells the app menus, so their items match it. */
export interface MenuState {
    /** Commands the window can run right now. */
    runnable: MenuCommand[]
    /** Commands whose item has a check mark. */
    checked: MenuCommand[]
    /** Names shown in place of items' own, such as "Merge into main…". */
    labels: Partial<Record<MenuCommand, string>>
}

/**
 * Commands that also undo and redo typing. Their items stay enabled, and when the window can't run them, the
 * focused text field undoes or redoes instead.
 */
export const TEXT_EDIT_COMMANDS: readonly MenuCommand[] = ['undo', 'redo']

/** The key that runs `command` on `platform`, or undefined for a command with no key. Redo is Ctrl+Y on Windows, as in other Windows apps. */
export function commandAccelerator(command: MenuCommand, platform: string): string | undefined {
    return command === 'redo' && platform === 'win32'
        ? 'Control+Y'
        : (MENU_COMMANDS[command] as { accelerator?: string }).accelerator
}

/** The keys of a key press that `undoCommandOfKey` reads. */
export interface PressedKey {
    key: string
    control: boolean
    shift: boolean
    alt: boolean
    meta: boolean
}

/**
 * Undo or Redo for a key press on Windows and Linux. Chromium handles these keys itself, as an undo of typing anywhere
 * in the page, before the menu sees them. On macOS the menu gets Cmd+Z first, so this returns null there.
 */
export function undoCommandOfKey(pressed: PressedKey, platform: string): MenuCommand | null {
    if (platform === 'darwin' || !pressed.control || pressed.alt || pressed.meta) return null
    const key = pressed.key.toLowerCase()
    if (key === 'z') return pressed.shift ? 'redo' : 'undo'
    if (key === 'y' && !pressed.shift) return 'redo'
    return null
}

/** Menu items the main process runs itself, so they work with no window open and over a dialog. */
export type AppAction = 'openGitHub' | 'reportProblem' | 'releaseNotes' | 'openLogs'

/** Electron menu roles the app menus use. */
export type MenuRole =
    | 'cut'
    | 'copy'
    | 'paste'
    | 'selectAll'
    | 'reload'
    | 'toggleDevTools'
    | 'togglefullscreen'
    | 'minimize'
    | 'close'
    | 'quit'
    | 'services'
    | 'hide'
    | 'hideOthers'
    | 'unhide'

export type MenuEntry =
    | {
          kind: 'command'
          command: MenuCommand
          // Replaces the command's own key, for a platform where it differs.
          accelerator?: string
          // An extra key for an item shown elsewhere. This entry stays hidden.
          isHidden?: boolean
          // The item can have a check mark.
          isCheckbox?: boolean
      }
    // Opens a window on the welcome screen. It runs in the main process, so it works with no window open.
    | { kind: 'new-window'; label: string; accelerator: string; searchWords?: readonly string[] }
    | {
          kind: 'role'
          role: MenuRole
          label: string
          accelerator?: string
          // An extra key for an item shown elsewhere. This entry stays hidden.
          isHidden?: boolean
          // The system handles the key itself, so the app only shows it.
          isSystemKey?: boolean
          searchWords?: readonly string[]
      }
    // Not Electron's zoom roles, so the app picks the steps and shows the percentage.
    | {
          kind: 'zoom'
          change: ZoomChange
          label: string
          accelerator: string
          // An extra key for an item shown elsewhere. This entry stays hidden.
          isHidden?: boolean
          searchWords?: readonly string[]
      }
    | { kind: 'app'; action: AppAction; label: string; searchWords?: readonly string[] }
    | { kind: 'separator' }

export type AppMenu =
    // macOS adds its search field to the menu with the help role.
    | { label: string; entries: MenuEntry[]; role?: 'help' }
    // macOS's own Window menu, which lists the open windows.
    | { label: string; role: 'windowMenu' }

const SEPARATOR: MenuEntry = { kind: 'separator' }

function command(name: MenuCommand, platform?: string): MenuEntry {
    return platform === undefined
        ? { kind: 'command', command: name }
        : { kind: 'command', command: name, accelerator: commandAccelerator(name, platform) }
}

function role(name: MenuRole, label: string, accelerator?: string, searchWords?: string[]): MenuEntry {
    return { kind: 'role', role: name, label, accelerator, searchWords }
}

function appAction(action: AppAction, label: string, searchWords: string[]): MenuEntry {
    return { kind: 'app', action, label, searchWords }
}

function zoom(change: ZoomChange, label: string, accelerator: string, searchWords: string[]): MenuEntry {
    return { kind: 'zoom', change, label, accelerator, searchWords }
}

/** The menus of the menu bar, in order. Reload and Developer tools are listed only when `isDevelopment` is true. */
export function appMenus(platform: string, isDevelopment: boolean): AppMenu[] {
    const isMac = platform === 'darwin'
    const newWindow: MenuEntry = {
        kind: 'new-window',
        label: 'New window',
        accelerator: 'CommandOrControl+Shift+N',
        searchWords: ['another window', 'second window']
    }
    const repositoryEntries = [
        newWindow,
        SEPARATOR,
        command('switchRepository'),
        command('openRepository'),
        command('createRepository'),
        command('cloneRepository'),
        command('closeRepository')
    ]
    // Close repository takes Ctrl+W, so Close window uses Alt+F4, or Cmd+Shift+W on macOS.
    const closeWindow: MenuEntry = isMac
        ? role('close', 'Close window', 'CommandOrControl+Shift+W')
        : { kind: 'role', role: 'close', label: 'Close window', accelerator: 'Alt+F4', isSystemKey: true }

    const appMenu: AppMenu[] = isMac
        ? [
              {
                  label: 'GitLantern',
                  entries: [
                      command('about'),
                      command('checkForUpdates'),
                      SEPARATOR,
                      command('settings'),
                      SEPARATOR,
                      role('services', 'Services'),
                      SEPARATOR,
                      role('hide', 'Hide GitLantern', 'Command+H'),
                      role('hideOthers', 'Hide others', 'Command+Alt+H'),
                      role('unhide', 'Show all', undefined, ['unhide']),
                      SEPARATOR,
                      role('quit', 'Quit GitLantern', 'Command+Q', ['exit', 'close app'])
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
                  platform === 'win32'
                      ? role('quit', 'Exit', undefined, ['quit', 'close app'])
                      : role('quit', 'Quit', 'Control+Q', ['exit', 'close app'])
              ]
    }
    const editMenu: AppMenu = {
        label: 'Edit',
        entries: [
            command('undo'),
            command('redo', platform),
            // Windows also accepts Ctrl+Shift+Z, and Linux also accepts Ctrl+Y.
            ...(isMac
                ? []
                : [
                      {
                          kind: 'command',
                          command: 'redo',
                          accelerator: platform === 'win32' ? 'Shift+Control+Z' : 'Control+Y',
                          isHidden: true
                      } satisfies MenuEntry
                  ]),
            SEPARATOR,
            role('cut', 'Cut', 'CommandOrControl+X'),
            role('copy', 'Copy', 'CommandOrControl+C'),
            role('paste', 'Paste', 'CommandOrControl+V'),
            role('selectAll', 'Select all', 'CommandOrControl+A', ['highlight all']),
            SEPARATOR,
            command('find')
        ]
    }
    const viewMenu: AppMenu = {
        label: 'View',
        entries: [
            command('searchCommands'),
            SEPARATOR,
            command('showChanges'),
            command('showHistory'),
            command('showReflog'),
            SEPARATOR,
            { kind: 'command', command: 'commandBar', isCheckbox: true },
            SEPARATOR,
            ...(isDevelopment
                ? [
                      role('reload', 'Reload', 'CommandOrControl+R'),
                      role('toggleDevTools', 'Developer tools', isMac ? 'Alt+Command+I' : 'Control+Shift+I'),
                      SEPARATOR
                  ]
                : []),
            zoom('reset', 'Actual size', 'CommandOrControl+0', ['reset zoom', 'default zoom', '100%']),
            zoom('in', 'Zoom in', 'CommandOrControl+Plus', [
                'bigger',
                'larger',
                'increase',
                'enlarge',
                'magnify'
            ]),
            // Ctrl+Plus needs Shift on most layouts.
            {
                kind: 'zoom',
                change: 'in',
                label: 'Zoom in',
                accelerator: 'CommandOrControl+=',
                isHidden: true
            },
            zoom('out', 'Zoom out', 'CommandOrControl+-', ['smaller', 'decrease', 'shrink']),
            SEPARATOR,
            role('togglefullscreen', 'Full screen', isMac ? 'Control+Command+F' : 'F11', ['fullscreen'])
        ]
    }
    const repositoryMenu: AppMenu = {
        label: 'Repository',
        entries: [
            command('fetch'),
            command('pull'),
            command('push'),
            SEPARATOR,
            command('typeGitCommand'),
            SEPARATOR,
            command('stash'),
            command('addRemote'),
            SEPARATOR,
            command('viewOnWeb'),
            command('openInEditor'),
            command('openFolder'),
            SEPARATOR,
            command('gitSettings')
        ]
    }
    const branchMenu: AppMenu = {
        label: 'Branch',
        entries: [
            command('switchBranch'),
            command('newBranch'),
            SEPARATOR,
            command('renameBranch'),
            command('deleteBranch'),
            SEPARATOR,
            command('mergeBranch'),
            command('squashBranch'),
            command('rebaseBranch'),
            command('interactiveRebase'),
            SEPARATOR,
            command('compareBranch'),
            SEPARATOR,
            command('newTag')
        ]
    }
    const windowMenu: AppMenu = isMac
        ? { label: 'Window', role: 'windowMenu' }
        : {
              label: 'Window',
              entries: [role('minimize', 'Minimize', undefined, ['minimise', 'taskbar']), closeWindow]
          }

    // On macOS, About and Check for updates… are in the GitLantern menu.
    const helpMenu: AppMenu = {
        label: 'Help',
        role: 'help',
        entries: [
            appAction('openGitHub', 'GitLantern on GitHub', ['source code', 'website']),
            appAction('reportProblem', 'Report a problem', ['bug', 'issue', 'feedback']),
            appAction('releaseNotes', 'Release notes', ['changelog', "what's new"]),
            SEPARATOR,
            appAction('openLogs', 'Open logs', ['log file', 'troubleshoot']),
            ...(isMac ? [] : [command('checkForUpdates'), SEPARATOR, command('about')])
        ]
    }

    return [...appMenu, fileMenu, editMenu, viewMenu, repositoryMenu, branchMenu, windowMenu, helpMenu]
}

/** The id of an entry's menu item, which `runMenuItem` takes. Hidden entries and separators have none. */
export function menuEntryId(entry: MenuEntry): string | null {
    switch (entry.kind) {
        case 'command':
            return entry.isHidden ? null : `command:${entry.command}`
        case 'new-window':
            return 'new-window'
        case 'app':
            return `app:${entry.action}`
        case 'role':
            return entry.isHidden ? null : `role:${entry.role}`
        case 'zoom':
            return entry.isHidden ? null : `zoom:${entry.change}`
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
    /** Words that also find the item in Search commands. They are never shown. */
    searchWords: readonly string[] | undefined
}

function searchWordsOf(entry: MenuEntry): readonly string[] | undefined {
    if (entry.kind === 'separator') return undefined
    if (entry.kind !== 'command') return entry.searchWords
    return (MENU_COMMANDS[entry.command] as { searchWords?: readonly string[] }).searchWords
}

// Services is a submenu and Search commands is already open. The others have their own rows in Search commands.
const NOT_IN_SEARCH_COMMANDS: readonly string[] = [
    'role:services',
    'command:searchCommands',
    'command:cloneRepository',
    'command:typeGitCommand',
    'command:addRemote',
    'command:renameBranch',
    'command:deleteBranch',
    'command:mergeBranch',
    'command:squashBranch',
    'command:rebaseBranch',
    'command:compareBranch'
]

/** The menu bar items that Search commands lists, in menu bar order. */
export function searchableMenuItems(platform: string): SearchableMenuItem[] {
    return appMenus(platform, false).flatMap((menu) =>
        'entries' in menu
            ? menu.entries.flatMap((entry) => {
                  const id = menuEntryId(entry)
                  if (id === null || NOT_IN_SEARCH_COMMANDS.includes(id)) return []
                  const command = entry.kind === 'command' ? entry.command : undefined
                  const searchWords = searchWordsOf(entry)
                  return [{ id, ...menuEntryText(entry), menuLabel: menu.label, command, searchWords }]
              })
            : []
    )
}

/** The label and shortcut an entry shows. */
export function menuEntryText(entry: MenuEntry): { label: string; accelerator: string | undefined } {
    if (entry.kind === 'command')
        return {
            label: MENU_COMMANDS[entry.command].label,
            accelerator:
                entry.accelerator ?? (MENU_COMMANDS[entry.command] as { accelerator?: string }).accelerator
        }
    if (entry.kind === 'separator') return { label: '', accelerator: undefined }
    return { label: entry.label, accelerator: entry.kind === 'app' ? undefined : entry.accelerator }
}
