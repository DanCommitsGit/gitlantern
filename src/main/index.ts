import { app, BrowserWindow, nativeTheme, shell } from 'electron'
import serve from 'electron-serve'
import { APP_ID } from './app-id'
import { keepDataFolderName } from './data-folder'
import { setApplicationMenu } from './app-menu'
import { createAppUpdater } from './app-updater'
import { createAppDataStore } from './app-data-store'
import { sendToAllWindows } from './broadcast'
import { logCrashes } from './crash-logging'
import { recoverFromCrashes } from './crash-recovery'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { registerIpcHandlers } from './ipc-handlers'
import { setGitReporter } from './git/git-reports'
import { logError, logInfo, logWarning } from './log'
import { createMainWindow } from './main-window'
import { NOTIFICATION_SOURCES } from '../shared/notifications'
import { createNotifications } from './notifications'
import { APP_DATA_NOT_SAVED, SETTINGS_NOT_OPENED } from './notification-messages'
import { RepositorySession } from './repository-session'
import { createSettingsStore } from './settings-store'
import { logStart } from './start-log'
import { denyAllPermissions, restrictWebContents } from './window-security'

// electron-serve's default scheme and hostname.
const SERVED_RENDERER_URL = 'app://-'

const rendererUrl =
    !app.isPackaged && process.env['ELECTRON_RENDERER_URL']
        ? process.env['ELECTRON_RENDERER_URL']
        : SERVED_RENDERER_URL

keepDataFolderName()
logCrashes()
setGitReporter({ info: logInfo, warning: logWarning })
serve({ directory: 'out/renderer' })
restrictWebContents(rendererUrl)

app.whenReady().then(() => {
    app.setAppUserModelId(APP_ID)
    void logStart()

    denyAllPermissions()
    setApplicationMenu()
    const notifications = createNotifications((raised) =>
        sendToAllWindows(IPC_CHANNELS.notificationsChanged, raised)
    )
    recoverFromCrashes(notifications)
    const settingsStore = createSettingsStore(undefined, () =>
        notifications.raise('warning', SETTINGS_NOT_OPENED, {
            action: 'open-logs',
            source: NOTIFICATION_SOURCES.settings
        })
    )
    nativeTheme.themeSource = settingsStore.get('theme')
    const updater = createAppUpdater(settingsStore)
    const session = new RepositorySession(
        createAppDataStore(undefined, () =>
            notifications.raise('warning', APP_DATA_NOT_SAVED, {
                action: 'open-logs',
                source: NOTIFICATION_SOURCES.appData
            })
        ),
        settingsStore,
        {
            onChange: () => sendToAllWindows(IPC_CHANNELS.repositoryChanged, null),
            onError: (error) => logError('Watching the repository failed', error)
        },
        (path) => shell.trashItem(path)
    )
    registerIpcHandlers(session, settingsStore, updater, notifications, rendererUrl)
    // A clone that is still running when the app quits is cancelled first, so its folder is removed.
    app.on('will-quit', (event) => {
        const stopping = session.stopClone()
        if (stopping === null) return

        event.preventDefault()
        void stopping.then(() => app.quit())
    })

    createMainWindow(rendererUrl)
    void updater.check()

    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) createMainWindow(rendererUrl)
    })
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})
