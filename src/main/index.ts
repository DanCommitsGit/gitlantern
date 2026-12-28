import { app, BrowserWindow, nativeTheme } from 'electron'
import serve from 'electron-serve'
import { APP_ID } from './app-id'
import { keepDataFolderName } from './data-folder'
import { setApplicationMenu } from './app-menu'
import { runAppAction } from './help-actions'
import { createAppUpdater } from './app-updater'
import { createAppDataStore } from './app-data-store'
import { logCrashes } from './crash-logging'
import { EditorControl } from './editors/editor-control'
import { recoverFromCrashes } from './crash-recovery'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { registerIpcHandlers, versionCopiesFolder } from './ipc-handlers'
import { folderOfLaunchData, launchFolderOf, programArgumentsOf } from './launch-folder'
import { createAppWindows } from './app-windows'
import { setGitReporter } from './git/git-reports'
import { logError, logInfo, logWarning } from './log'
import { NOTIFICATION_SOURCES } from '../shared/notifications'
import { createNotifications } from './notifications'
import { APP_DATA_NOT_SAVED, SETTINGS_NOT_OPENED } from './notification-messages'
import { createSettingsStore } from './settings-store'
import { logStart } from './start-log'
import { addTextFieldMenus } from './text-field-menu'
import { removeOldVersionCopies } from './version-copies'
import { denyAllPermissions, restrictWebContents } from './window-security'

// electron-serve's default scheme and hostname.
const SERVED_RENDERER_URL = 'app://-'

const rendererUrl =
    !app.isPackaged && process.env['ELECTRON_RENDERER_URL']
        ? process.env['ELECTRON_RENDERER_URL']
        : SERVED_RENDERER_URL

keepDataFolderName()
const launchFolder = launchFolderOf(programArgumentsOf(process.argv, process.defaultApp === true))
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
    addTextFieldMenus()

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
    const appMenu = setApplicationMenu(
        () => windows.open(),
        (action) => {
            // Every window uses the same git, so any window's session can read it.
            const session = windows.sessions.all()[0]
            runAppAction(action, session === undefined ? null : () => session.readGit()).catch(
                (error: unknown) => logError(`The menu item for ${action} failed`, error)
            )
        }
    )
    const editors = new EditorControl(appData, settingsStore)
    registerIpcHandlers(windows, settingsStore, updater, notifications, appMenu, editors, rendererUrl)

    windows.openStartupWindows(launchFolder)
    void updater.check()

    app.on('second-instance', (_event, _argv, _workingDirectory, additionalData) => {
        const folder = folderOfLaunchData(additionalData)
        if (folder !== null) void windows.openFolder(folder)
        else if (windows.showHiddenWindows()) return
        // With no repository windows open, open what a new launch would.
        else if (windows.sessions.windowIds().length === 0) windows.openStartupWindows(null)
        else windows.open()
    })
    app.on('activate', function () {
        if (!windows.showHiddenWindows() && windows.sessions.windowIds().length === 0) windows.open()
    })
}
