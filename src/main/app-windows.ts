import { app, BrowserWindow, shell, webContents } from 'electron'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { NOTIFICATION_SOURCES } from '../shared/notifications'
import { runAsAdministrator } from './administrator/run-as-administrator'
import { createBackgroundPushes } from './background-push/background-pushes'
import { showNotification } from './background-push/push-notifications'
import { notifyCommandEnd } from './command-notification'
import { basename, join, resolve } from 'node:path'
import { createPushPopups } from './background-push/push-popups'
import type { PushTracker } from './background-push/push-tracker'
import { askBeforeClosing, hasCloseQuestion } from './close-questions'
import { Asker } from './git-questions/asker'
import { writeAskpassScript } from './git-questions/askpass-script'
import { QuestionQueue } from './git-questions/question-queue'
import { QuestionServer } from './git-questions/question-server'
import { logError } from './log'
import { createMainWindow } from './main-window'
import type { Notifications } from './notifications'
import { updateRecentRepositoryMenus } from './recent-repository-menus'
import {
    readRepositoryTop,
    RepositorySession,
    type AppDataStore,
    type GitInUse,
    type WindowLink
} from './repository-session'
import type { SettingsStore } from './settings'
import type { WindowPlacement } from './window-placement'
import { savePlacementOf } from './window-placement-saving'
import { WindowSessions } from './window-sessions'

export interface AppWindows {
    sessions: WindowSessions<RepositorySession>
    /** The questions git is asking in the window with this id. */
    questionsOf(windowId: number): QuestionQueue
    /** Branch and tag pushes go through this, so a window closed during one stays hidden until the push ends. */
    pushes: PushTracker
    /** Shows the windows that are hidden until their push ends. Returns false when there are none. */
    showHiddenWindows(): boolean
    /** Opens a window that starts on `startupRepository`, or on the welcome screen when it is null. */
    open(startupRepository?: string | null): BrowserWindow
    /**
     * Brings forward the window that shows the repository `folder` is in, or opens a window that starts on `folder`
     * when none does.
     */
    openFolder(folder: string): Promise<void>
    /**
     * Opens the windows the app starts with: one on `launchFolder` when it isn't null, or else those open at the last
     * quit, or one on the welcome screen. Each window takes the saved placement of its repository, or else that of
     * the last used window.
     */
    openStartupWindows(launchFolder: string | null): void
    /**
     * Asks in each window with a running clone or a changed rebase list whether it may close. Resolves true when
     * there is nothing to ask or every answer lets the window close, and later close and quit prompts are then skipped.
     */
    confirmQuit(): Promise<boolean>
    /** For a confirmed quit that didn't happen, so closing and quitting ask again. */
    withdrawQuitConfirmation(): void
}

function windowOf(windowId: number): BrowserWindow | null {
    const contents = webContents.fromId(windowId)
    return contents === undefined ? null : BrowserWindow.fromWebContents(contents)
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
    // A quit is waiting for running pushes to end, with every window hidden.
    let isQuitPending = false
    let isQuitting = false
    // Saves a window's placement without waiting, by window id.
    const placementSavers = new Map<number, () => void>()
    const questionQueues = new Map<number, QuestionQueue>()
    const questionServer = new QuestionServer()
    let askpassScript: Promise<string> | null = null

    // Written once for each start of the app, and again after a failure.
    function askpassScriptPath(): Promise<string> {
        askpassScript ??= writeAskpassScript(join(app.getPath('userData'), 'askpass')).catch(
            (error: unknown) => {
                askpassScript = null
                throw error
            }
        )
        return askpassScript
    }

    const popups = createPushPopups(rendererUrl)
    const backgroundPushes = createBackgroundPushes({
        store,
        settingsStore,
        platform: process.platform,
        showPopup: (content, onOpen) => popups.show(content, onOpen),
        showNotification: (title, body, handlers) => showNotification(title, body, handlers),
        showWindow,
        destroyWindow: (windowId) => windowOf(windowId)?.destroy(),
        openFolder: (folder) =>
            openFolder(folder)
                .then(() => {
                    // A window that already had the repository open hasn't been told about the failure.
                    const windowId = sessions.windowShowing(folder)
                    if (windowId !== null) raiseSavedPushFailure(windowId)
                })
                .catch((error: unknown) =>
                    logError('Could not open the repository of a finished push', error)
                ),
        onAllFinished: finishPendingQuit
    })
    const { tracker: pushes } = backgroundPushes

    function raiseSavedPushFailure(windowId: number): void {
        const repositoryPath = sessions.get(windowId).openRepositoryPath()
        const failure = repositoryPath === null ? undefined : store.get('pushFailures')[repositoryPath]
        if (failure === undefined) return
        notifications.raise('error', failure, { source: NOTIFICATION_SOURCES.sync, windowId })
    }

    function withdrawQuitConfirmation(): void {
        isQuitConfirmed = false
        isQuitting = false
    }

    function cancelPendingQuit(): void {
        if (!isQuitPending) return
        isQuitPending = false
        withdrawQuitConfirmation()
        sessions.cancelQuitting()
    }

    function showWindow(windowId: number): void {
        const window = windowOf(windowId)
        if (window === null) return
        cancelPendingQuit()
        const wasHidden = backgroundPushes.hiddenWindowIds().includes(windowId)
        backgroundPushes.markShown(windowId)
        sessions.markReopened(windowId)
        if (wasHidden) raiseSavedPushFailure(windowId)
        if (window.isMinimized()) window.restore()
        window.show()
        window.focus()
    }

    function showHiddenWindows(): boolean {
        const hiddenWindowIds = backgroundPushes.hiddenWindowIds()
        for (const windowId of hiddenWindowIds) showWindow(windowId)
        return hiddenWindowIds.length > 0
    }

    function hideUntilPushEnds(windowId: number): void {
        // Nobody sees a question in a hidden window. A later question shows the window again.
        questionQueues.get(windowId)?.cancelAll()
        backgroundPushes.markHidden(windowId)
        windowOf(windowId)?.hide()
    }

    // The windows that were only waiting for another window's push are closed, and the app quits once no window or
    // push popup is left.
    function finishPendingQuit(): void {
        if (!isQuitPending) return
        sessions.startQuitting()
        // Waits until the push that ended last has been reported.
        setImmediate(() => {
            if (!isQuitPending) return
            backgroundPushes.closeIdleWindows()
            if (BrowserWindow.getAllWindows().length === 0) app.quit()
        })
    }

    app.on('window-all-closed', () => {
        if (isQuitPending) app.quit()
    })

    function open(startupRepository: string | null = null, placement?: WindowPlacement): BrowserWindow {
        cancelPendingQuit()
        const window = createMainWindow(rendererUrl, placement)
        const windowId = window.webContents.id
        const link = withSavedPushFailures(sessions.linkFor(windowId, showWindow), windowId)
        const questions = new QuestionQueue((question) => {
            if (window.isDestroyed()) return
            window.webContents.send(IPC_CHANNELS.gitQuestionChanged, question)
            if (question !== null && backgroundPushes.hiddenWindowIds().includes(windowId)) {
                showWindow(windowId)
            }
        })
        questionQueues.set(windowId, questions)
        const session = new RepositorySession(
            store,
            settingsStore,
            {
                onChange: () => {
                    if (!window.isDestroyed()) window.webContents.send(IPC_CHANNELS.repositoryChanged, null)
                },
                onError: (error) => logError('Watching the repository failed', error),
                onCommandsEnd: (command) => {
                    const repositoryPath = session.openRepositoryPath()
                    if (repositoryPath !== null && settingsStore.get('commandNotifications')) {
                        notifyCommandEnd(window, basename(repositoryPath), command)
                    }
                },
                onTypedCommandChanged: (state) => {
                    if (!window.isDestroyed()) {
                        window.webContents.send(IPC_CHANNELS.typedCommandChanged, state)
                    }
                },
                onTypedCommandRecord: (record) => {
                    if (!window.isDestroyed()) {
                        window.webContents.send(IPC_CHANNELS.typedCommandRecorded, record)
                    }
                },
                onCommandProgress: () => {
                    if (!window.isDestroyed()) {
                        window.webContents.send(IPC_CHANNELS.commandProgressChanged, null)
                    }
                }
            },
            (path) => shell.trashItem(path),
            gitInUse,
            {
                ...link,
                onRepositoryChanged: () => {
                    link.onRepositoryChanged()
                    savePlacement()
                },
                onRecentRepositoriesChanged: updateRecentMenus
            },
            runAsAdministrator,
            () =>
                new Asker({
                    server: questionServer,
                    scriptPath: askpassScriptPath,
                    askUser: questions.ask
                })
        )
        sessions.add(windowId, session, startupRepository)
        const savePlacement = savePlacementOf(
            window,
            store,
            () => session.openRepositoryPath(),
            () => isQuitting || isQuitPending
        )
        placementSavers.set(windowId, savePlacement)

        let isCloseConfirmed = false
        window.on('close', (event) => {
            savePlacement()
            if (!isCloseConfirmed && !isQuitConfirmed && hasCloseQuestion(window, ...runningIn(session))) {
                event.preventDefault()
                void ask(window).then((shouldClose) => {
                    if (!shouldClose) return
                    isCloseConfirmed = true
                    window.close()
                })
            } else if (pushes.isPushing(windowId)) {
                event.preventDefault()
                // The window is only hidden, so a later close asks again.
                isCloseConfirmed = false
                hideUntilPushEnds(windowId)
                sessions.markClosed(windowId)
            }
        })
        window.on('closed', () => {
            placementSavers.delete(windowId)
            backgroundPushes.markShown(windowId)
            sessions.remove(windowId)
            notifications.removeWindow(windowId)
            questions.close()
            questionQueues.delete(windowId)
            const cleanup = session.dispose()
            cloneCleanups.add(cleanup)
            void cleanup.finally(() => cloneCleanups.delete(cleanup))
        })
        return window
    }

    function withSavedPushFailures(link: WindowLink, windowId: number): WindowLink {
        return {
            ...link,
            onRepositoryChanged: () => {
                link.onRepositoryChanged()
                raiseSavedPushFailure(windowId)
            }
        }
    }

    async function openFolder(folder: string): Promise<void> {
        // Until a window has checked git, no window shows a repository.
        const top =
            gitInUse.git === null ? null : await readRepositoryTop(gitInUse.git, folder).catch(() => null)
        const shownWindowId = top?.kind === 'repository' ? sessions.windowShowing(top.path) : null
        if (shownWindowId === null) open(folder)
        else showWindow(shownWindowId)
    }

    function updateRecentMenus(): void {
        updateRecentRepositoryMenus(store, openFolder)
    }

    // What closing the session's window would end: a clone, and a command.
    function runningIn(session: RepositorySession): [isCloning: boolean, isRunningCommand: boolean] {
        return [session.isCloning(), session.isRunningCommand()]
    }

    // Asks what closing the window would lose, and ends a running command when the window may close.
    async function ask(window: BrowserWindow): Promise<boolean> {
        const session = sessions.get(window.webContents.id)
        const isRebaseCommand = session.isRunningRebaseCommand()
        if (!(await askBeforeClosing(window, ...runningIn(session), isRebaseCommand))) return false
        await session.endCommandRun().catch((error: unknown) => logError('Could not stop a command', error))
        return true
    }

    // A window hidden until its push ends had its questions answered when it was closed.
    function windowsToAsk(): BrowserWindow[] {
        const hiddenWindowIds = backgroundPushes.hiddenWindowIds()
        return sessions
            .windowIds()
            .filter((windowId) => !hiddenWindowIds.includes(windowId))
            .map(windowOf)
            .filter((window) => window !== null)
            .filter((window) => hasCloseQuestion(window, ...runningIn(sessions.get(window.webContents.id))))
    }

    async function confirmQuit(): Promise<boolean> {
        for (const window of windowsToAsk()) {
            if (!(await ask(window))) return false
        }
        isQuitConfirmed = true
        return true
    }

    app.on('before-quit', (event) => {
        // A quit with a running push hides the windows without closing them.
        for (const savePlacement of placementSavers.values()) savePlacement()
        if (!isQuitConfirmed && windowsToAsk().length > 0) {
            event.preventDefault()
            void confirmQuit().then((shouldQuit) => {
                if (shouldQuit) app.quit()
            })
        } else if (pushes.hasPushes()) {
            event.preventDefault()
            isQuitPending = true
            for (const windowId of sessions.windowIds()) hideUntilPushEnds(windowId)
        } else {
            isQuitting = true
            sessions.startQuitting()
        }
    })

    // A cancelled clone removes its folder, which has to finish before the app exits.
    app.on('will-quit', (event) => {
        if (cloneCleanups.size === 0) return
        event.preventDefault()
        void Promise.all(cloneCleanups).then(() => app.quit())
    })

    updateRecentMenus()

    return {
        sessions,
        questionsOf: (windowId) => {
            const questions = questionQueues.get(windowId)
            if (questions === undefined) throw new Error('This window has no questions')
            return questions
        },
        pushes,
        showHiddenWindows,
        open: (startupRepository) => open(startupRepository),
        confirmQuit,
        withdrawQuitConfirmation,
        openFolder,
        openStartupWindows: (launchFolder) => {
            // Read before any window opens, because a window saves its own placement once focused.
            const placements = store.get('windowPlacements')
            const lastPlacement = store.get('lastWindowPlacement') ?? undefined
            if (launchFolder !== null) {
                // `resolve` gives the form repository paths are saved in.
                open(launchFolder, placements[resolve(launchFolder)] ?? lastPlacement)
                return
            }
            const startupRepositories =
                settingsStore.get('startupPlace') === 'last-repository'
                    ? [...new Set(store.get('openRepositories'))]
                    : []
            if (startupRepositories.length === 0) open(null, lastPlacement)
            for (const repositoryPath of startupRepositories) {
                open(repositoryPath, placements[repositoryPath] ?? lastPlacement)
            }
        }
    }
}
