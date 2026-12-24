import { app, Menu } from 'electron'
import { basename } from 'node:path'
import { jumpListItems, MAX_RECENT_MENU_ITEMS, repositoriesToForget } from './jump-list'
import { logError, logWarning } from './log'
import type { AppDataStore } from './repository-session'

// A repository the user removed from the jump list leaves the recent list, unless a window has it open.
function updateJumpList(store: AppDataStore): void {
    const removedArguments = app.getJumpListSettings().removedItems.map((item) => item.args ?? '')
    const recentPaths = store.get('recentRepositories')
    const openPaths = store.get('openRepositories')
    const forgotten = new Set(repositoriesToForget(recentPaths, removedArguments, openPaths))
    if (forgotten.size > 0) {
        store.set(
            'recentRepositories',
            recentPaths.filter((path) => !forgotten.has(path))
        )
        const openTimes = Object.entries(store.get('recentOpenTimes'))
        store.set('recentOpenTimes', Object.fromEntries(openTimes.filter(([path]) => !forgotten.has(path))))
    }

    const program = process.env.PORTABLE_EXECUTABLE_FILE ?? process.execPath
    const items = jumpListItems(store.get('recentRepositories'), removedArguments, program)
    const result = app.setJumpList(
        items.length === 0 ? [] : [{ type: 'custom', name: 'Recent repositories', items }]
    )
    if (result !== 'ok') logWarning(`Could not update the taskbar's recent repositories: ${result}`)
}

/** Puts the recent repositories in the Windows taskbar menu or the macOS Dock menu. */
export function updateRecentRepositoryMenus(
    store: AppDataStore,
    openFolder: (folder: string) => Promise<void>
): void {
    try {
        // Windows keeps one jump list per app ID, which a development run shares with the installed app.
        if (process.platform === 'win32' && app.isPackaged) updateJumpList(store)
        if (process.platform !== 'darwin') return
        const paths = store.get('recentRepositories').slice(0, MAX_RECENT_MENU_ITEMS)
        app.dock?.setMenu(
            Menu.buildFromTemplate(
                paths.map((path) => ({
                    label: basename(path),
                    click: () =>
                        void openFolder(path).catch((error: unknown) =>
                            logError('Could not open a repository from the Dock menu', error)
                        )
                }))
            )
        )
    } catch (error) {
        logError('Could not update the recent repositories menu', error)
    }
}
