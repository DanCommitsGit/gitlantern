import { app, BrowserWindow, nativeTheme } from 'electron'
import serve from 'electron-serve'
import { APP_ID } from './app-id'
import { keepDataFolderName } from './data-folder'
import { setApplicationMenu } from './app-menu'
import { createAppUpdater } from './app-updater'
import { createAppDataStore } from './app-data-store'
import { logCrashes } from './crash-logging'
import { recoverFromCrashes } from './crash-recovery'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { registerIpcHandlers, versionCopiesFolder } from './ipc-handlers'
import { folderOfLaunchData, launchFolderOf } from './launch-folder'
import { createAppWindows } from './app-windows'
import { setGitReporter } from './git/git-reports'
import { logError, logInfo, logWarning } from './log'
import { NOTIFICATION_SOURCES } from '../shared/notifications'
import { createNotifications } from './notifications'
import { APP_DATA_NOT_SAVED, SETTINGS_NOT_OPENED } from './notification-messages'
import { createSettingsStore } from './settings-store'
import { logStart } from './start-log'
import { removeOldVersionCopies } from './version-copies'
import { denyAllPermissions, restrictWebContents } from './window-security'

// electron-serve's default scheme and hostname.
const SERVED_RENDERER_URL = 'app://-'

const rendererUrl =
    !app.isPackaged && process.env['ELECTRON_RENDERER_URL']
        ? process.env['ELECTRON_RENDERER_URL']
        : SERVED_RENDERER_URL

keepDataFolderName()
// In dev, argv[1] is the app's script, so the folder comes after it.
const launchFolder = launchFolderOf(process.argv.slice(process.defaultApp ? 2 : 1))
// The lock is held in the data folder, so it must be taken after the folder is chosen. Launching the app again
// while it runs opens a new window in the running app. The running app gets the folder from the lock's additionalData.
if (!app.requestSingleInstanceLock({ launchFolder })) {
    app.quit()
} else {
    start()
}

function start(): void {
    logCrashes()
    setGitReporter({ info: logInfo, warning: logWarning })
    serve({ directory: 'out/renderer' })
    restrictWebContents(rendererUrl)

    app.whenReady().then(whenReady)

    app.on('window-all-closed', () => {
        if (process.platform !== 'darwin') {
            app.quit()
        }
    })
}

function whenReady(): void {
    app.setAppUserModelId(APP_ID)
    void logStart()
    removeOldVersionCopies(versionCopiesFolder(), Date.now()).catch((error: unknown) =>
        logError('Could not delete old copies from Open this version', error)
    )

    denyAllPermissions()
    const notifications = createNotifications(() => {
        for (const window of BrowserWindow.getAllWindows()) {
            window.webContents.send(
                IPC_CHANNELS.notificationsChanged,
                notifications.list(window.webContents.id)
            )
        }
    })
    recoverFromCrashes(notifications)
    const settingsStore = createSettingsStore(undefined, () =>
        notifications.raise('warning', SETTINGS_NOT_OPENED, {
            action: 'open-logs',
            source: NOTIFICATION_SOURCES.settings
        })
    )
    nativeTheme.themeSource = settingsStore.get('theme')
    const updater = createAppUpdater(settingsStore)
    const appData = createAppDataStore(undefined, () =>
        notifications.raise('warning', APP_DATA_NOT_SAVED, {
            action: 'open-logs',
            source: NOTIFICATION_SOURCES.appData
        })
    )
    const windows = createAppWindows(appData, settingsStore, notifications, rendererUrl)
    setApplicationMenu(() => windows.open())
    registerIpcHandlers(windows, settingsStore, updater, notifications, rendererUrl)

    windows.openStartupWindows(launchFolder)
    void updater.check()

    app.on('second-instance', (_event, _argv, _workingDirectory, additionalData) => {
        const folder = folderOfLaunchData(additionalData)
        if (folder === null) windows.open()
        else void windows.openFolder(folder)
    })
    app.on('activate', function () {
        if (BrowserWindow.getAllWindows().length === 0) windows.open()
    })
}
