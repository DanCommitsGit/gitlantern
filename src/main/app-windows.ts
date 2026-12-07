import { app, BrowserWindow, dialog, shell, webContents } from 'electron'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { logError } from './log'
import { createMainWindow } from './main-window'
import type { Notifications } from './notifications'
import { readRepositoryTop, RepositorySession, type AppDataStore, type GitInUse } from './repository-session'
import type { SettingsStore } from './settings'
import { WindowSessions } from './window-sessions'

export interface AppWindows {
    sessions: WindowSessions<RepositorySession>
    /** Opens a window that starts on `startupRepository`, or on the welcome screen when it is null. */
    open(startupRepository?: string | null): BrowserWindow
    /**
     * Brings forward the window that shows the repository `folder` is in, or opens a window that starts on `folder`
     * when none does.
     */
    openFolder(folder: string): Promise<void>
    /**
     * Opens the windows the app starts with: one on `launchFolder` when it isn't null, or else those open at the last
     * quit, or one on the welcome screen.
     */
    openStartupWindows(launchFolder: string | null): void
    /**
     * Asks in each window with a running clone whether to cancel it. Resolves true when there is no clone or every
     * answer is to cancel, and later close and quit prompts are then skipped.
     */
    confirmQuit(): Promise<boolean>
}

function windowOf(windowId: number): BrowserWindow | null {
    const contents = webContents.fromId(windowId)
    return contents === undefined ? null : BrowserWindow.fromWebContents(contents)
}

function showWindow(windowId: number): void {
    const window = windowOf(windowId)
    if (window === null) return
    if (window.isMinimized()) window.restore()
    window.focus()
}

async function askToCancelClone(window: BrowserWindow): Promise<boolean> {
    const { response } = await dialog.showMessageBox(window, {
        type: 'warning',
        message: 'A clone is still running',
        detail: 'Closing this window cancels the clone and removes the folder it was cloning into.',
        buttons: ['Cancel clone and close', 'Keep window open'],
        defaultId: 1,
        cancelId: 1,
        // Windows would otherwise show these as command links.
        noLink: true
    })
    return response === 0
}

export function createAppWindows(
    store: AppDataStore,
    settingsStore: SettingsStore,
    notifications: Notifications,
    rendererUrl: string
): AppWindows {
    const gitInUse: GitInUse = { git: null }
    const sessions = new WindowSessions<RepositorySession>(store)
    // The cleanup of each clone cancelled by closing its window, which the app waits for before it quits.
    const cloneCleanups = new Set<Promise<void>>()
    let isQuitConfirmed = false

    function open(startupRepository: string | null = null): BrowserWindow {
        const window = createMainWindow(rendererUrl)
        const windowId = window.webContents.id
        const session = new RepositorySession(
            store,
            settingsStore,
            {
                onChange: () => {
                    if (!window.isDestroyed()) window.webContents.send(IPC_CHANNELS.repositoryChanged, null)
                },
                onError: (error) => logError('Watching the repository failed', error)
            },
            (path) => shell.trashItem(path),
            gitInUse,
            sessions.linkFor(windowId, showWindow)
        )
        sessions.add(windowId, session, startupRepository)

        let isCloseConfirmed = false
        window.on('close', (event) => {
            if (isCloseConfirmed || isQuitConfirmed || !session.isCloning()) return
            event.preventDefault()
            void askToCancelClone(window).then((shouldClose) => {
                if (!shouldClose) return
                isCloseConfirmed = true
                window.close()
            })
        })
        window.on('closed', () => {
            sessions.remove(windowId)
            notifications.removeWindow(windowId)
            const cleanup = session.dispose()
            cloneCleanups.add(cleanup)
            void cleanup.finally(() => cloneCleanups.delete(cleanup))
        })
        return window
    }

    async function openFolder(folder: string): Promise<void> {
        // Until a window has checked git, no window shows a repository.
        const top =
            gitInUse.git === null ? null : await readRepositoryTop(gitInUse.git, folder).catch(() => null)
        const shownWindowId = top?.kind === 'repository' ? sessions.windowShowing(top.path) : null
        if (shownWindowId === null) open(folder)
        else showWindow(shownWindowId)
    }

    function cloningWindows(): BrowserWindow[] {
        return sessions
            .windowIds()
            .filter((windowId) => sessions.get(windowId).isCloning())
            .map(windowOf)
            .filter((window) => window !== null)
    }

    async function confirmQuit(): Promise<boolean> {
        for (const window of cloningWindows()) {
            if (!(await askToCancelClone(window))) return false
        }
        isQuitConfirmed = true
        return true
    }

    app.on('before-quit', (event) => {
        if (isQuitConfirmed || cloningWindows().length === 0) {
            sessions.startQuitting()
            return
        }

        event.preventDefault()
        void confirmQuit().then((shouldQuit) => {
            if (shouldQuit) app.quit()
        })
    })

    // A cancelled clone removes its folder, which has to finish before the app exits.
    app.on('will-quit', (event) => {
        if (cloneCleanups.size === 0) return
        event.preventDefault()
        void Promise.all(cloneCleanups).then(() => app.quit())
    })

    return {
        sessions,
        open,
        confirmQuit,
        openFolder,
        openStartupWindows: (launchFolder) => {
            if (launchFolder !== null) {
                open(launchFolder)
                return
            }
            const startupRepositories =
                settingsStore.get('startupPlace') === 'last-repository'
                    ? [...new Set(store.get('openRepositories'))]
                    : []
            if (startupRepositories.length === 0) open()
            for (const repositoryPath of startupRepositories) open(repositoryPath)
        }
    }
}
