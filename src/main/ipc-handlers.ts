import {
    app,
    BrowserWindow,
    clipboard,
    dialog,
    ipcMain,
    nativeTheme,
    type IpcMainInvokeEvent,
    type OpenDialogOptions
} from 'electron'
import { basename, join } from 'node:path'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { sendToAllWindows } from './broadcast'
import {
    requireBoolean,
    requireBranchName,
    requireCommitHash,
    requireCommitRequest,
    requireCount,
    requireFileChange,
    requireLogScope,
    requireNonEmptyStrings,
    requireNonEmptyString,
    requirePullMode,
    requireSeverity,
    requireString,
    requireStrings,
    requireSwitchTarget,
    requireTagName,
    requireTagRequest
} from './ipc-validation'
import { logError, logInfo, showLogFile } from './log'
import { setDialogOpen } from './main-window'
import type { Notifications } from './notifications'
import { readOpenSourceNotices } from './open-source-notices'
import type { RepositorySession } from './repository-session'
import { readSettings, saveSetting, type SettingsStore } from './settings'
import type { Updater } from './updater'
import { isSameOrigin } from './url-policy'

export function registerIpcHandlers(
    session: RepositorySession,
    settingsStore: SettingsStore,
    updater: Updater,
    notifications: Notifications,
    rendererUrl: string
): void {
    function handle(channel: string, handler: (...values: unknown[]) => unknown): void {
        ipcMain.handle(channel, async (event: IpcMainInvokeEvent, ...values: unknown[]) => {
            try {
                const origin = event.senderFrame?.origin
                if (origin === undefined || !isSameOrigin(origin, rendererUrl)) {
                    throw new Error('Rejected a message from another origin')
                }
                return await handler(...values)
            } catch (error) {
                // The arguments can hold names, emails, paths and commit messages, so they stay out of the log.
                logError(`${channel} failed`, error)
                throw error
            }
        })
    }

    async function choosePath(options: OpenDialogOptions): Promise<string | null> {
        const window = BrowserWindow.getFocusedWindow()
        const { canceled, filePaths } = window
            ? await dialog.showOpenDialog(window, options)
            : await dialog.showOpenDialog(options)
        return canceled ? null : filePaths[0]
    }

    handle(IPC_CHANNELS.checkGit, () => session.checkGit())
    handle(IPC_CHANNELS.checkInstalledGit, () => session.checkInstalledGit())
    handle(IPC_CHANNELS.chooseGitLocation, async () => {
        const gitPath = await choosePath({ properties: ['openFile'] })
        return gitPath === null ? null : session.useGitLocation(gitPath)
    })
    handle(IPC_CHANNELS.recentRepositories, () =>
        session.recentRepositories().map((path) => ({ path, name: basename(path) }))
    )
    handle(IPC_CHANNELS.chooseFolder, () => choosePath({ properties: ['openDirectory', 'createDirectory'] }))
    handle(IPC_CHANNELS.openRepository, (folder) => session.open(requireString(folder)))
    handle(IPC_CHANNELS.openStartupRepository, () =>
        settingsStore.get('startupPlace') === 'last-repository' ? session.openLastRepository() : null
    )
    handle(IPC_CHANNELS.trustPendingRepository, () => session.trustPending())
    handle(IPC_CHANNELS.createRepository, (folder) => session.create(requireString(folder)))
    handle(IPC_CHANNELS.cloneRepository, (url, parentFolder) =>
        session.clone(requireNonEmptyString(url), requireNonEmptyString(parentFolder), (line) =>
            sendToAllWindows(IPC_CHANNELS.cloneProgressChanged, line)
        )
    )
    handle(IPC_CHANNELS.cancelClone, () => session.cancelClone())
    handle(IPC_CHANNELS.closeRepository, () => session.close())
    handle(IPC_CHANNELS.readStatus, () => session.readStatus())
    handle(IPC_CHANNELS.readBranches, () => session.readBranches())
    handle(IPC_CHANNELS.readRemoteBranches, () => session.readRemoteBranches())
    handle(IPC_CHANNELS.saveTagListCollapsed, (isCollapsed) =>
        session.saveTagListCollapsed(requireBoolean(isCollapsed))
    )
    handle(IPC_CHANNELS.readTags, () => session.readTags())
    handle(IPC_CHANNELS.isValidTagName, (tagName) => session.isValidTagName(requireString(tagName)))
    handle(IPC_CHANNELS.createTag, (request) => session.createTag(requireTagRequest(request)))
    handle(IPC_CHANNELS.pushTag, (tagName) => session.pushTag(requireTagName(tagName)))
    handle(IPC_CHANNELS.deleteTag, (tagName, alsoFromRemote) =>
        session.deleteTag(requireTagName(tagName), requireBoolean(alsoFromRemote))
    )
    handle(IPC_CHANNELS.saveCollapsedBranchGroups, (groups) =>
        session.saveCollapsedBranchGroups(requireStrings(groups))
    )
    handle(IPC_CHANNELS.readDiff, (change, staged, showLarge) =>
        session.readDiff(requireFileChange(change), requireBoolean(staged), requireBoolean(showLarge))
    )
    handle(IPC_CHANNELS.readCommitLog, (scope, search, skip) =>
        session.readCommitLog(requireLogScope(scope), requireString(search), requireCount(skip))
    )
    handle(IPC_CHANNELS.readCommitFiles, (commitHash) =>
        session.readCommitFiles(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.readCommitDiff, (commitHash, change, showLarge) =>
        session.readCommitDiff(
            requireCommitHash(commitHash),
            requireFileChange(change),
            requireBoolean(showLarge)
        )
    )
    handle(IPC_CHANNELS.stageFiles, (paths) => session.stageFiles(requireNonEmptyStrings(paths)))
    handle(IPC_CHANNELS.stageAll, () => session.stageAll())
    handle(IPC_CHANNELS.unstageFiles, (paths) => session.unstageFiles(requireNonEmptyStrings(paths)))
    handle(IPC_CHANNELS.unstageAll, () => session.unstageAll())
    handle(IPC_CHANNELS.restoreFiles, (paths) => session.restoreFiles(requireNonEmptyStrings(paths)))
    handle(IPC_CHANNELS.commit, (request) => session.commit(requireCommitRequest(request)))
    handle(IPC_CHANNELS.readLastCommit, () => session.readLastCommit())
    handle(IPC_CHANNELS.readDate, (text) => session.readDate(requireNonEmptyString(text)))
    handle(IPC_CHANNELS.fetch, () => session.fetch())
    handle(IPC_CHANNELS.pull, (mode) => session.pull(requirePullMode(mode)))
    handle(IPC_CHANNELS.push, () => session.push())
    handle(IPC_CHANNELS.switchBranch, (target) => session.switchBranch(requireSwitchTarget(target)))
    handle(IPC_CHANNELS.stashAndSwitch, (target, overwrittenPaths) =>
        session.stashAndSwitch(requireSwitchTarget(target), requireStrings(overwrittenPaths))
    )
    handle(IPC_CHANNELS.createBranch, (branchName) => session.createBranch(requireBranchName(branchName)))
    handle(IPC_CHANNELS.forcePush, (checkIncludes) => session.forcePush(requireBoolean(checkIncludes)))
    handle(IPC_CHANNELS.readRemoteOnlyCommits, () => session.readRemoteOnlyCommits())
    handle(IPC_CHANNELS.readAuthors, () => session.readAuthors())
    handle(IPC_CHANNELS.saveIdentity, (name, email) =>
        session.saveIdentity(requireString(name), requireString(email))
    )
    handle(IPC_CHANNELS.copyText, (text) => clipboard.writeText(requireString(text)))
    handle(IPC_CHANNELS.setDialogOpen, (open) => setDialogOpen(requireBoolean(open)))
    handle(IPC_CHANNELS.readOpenSourceNotices, () =>
        // The build writes the lists to out/notices, next to the bundled out/main folder that holds this code.
        readOpenSourceNotices(join(__dirname, '../notices'), {
            app: app.getVersion(),
            electron: process.versions.electron
        })
    )
    handle(IPC_CHANNELS.readSettings, () => readSettings(settingsStore))
    handle(IPC_CHANNELS.saveSetting, async (key, value) => {
        const previousGitSource = settingsStore.get('gitSource')
        const previousRefreshTrigger = settingsStore.get('refreshTrigger')
        const savedSettings = saveSetting(settingsStore, key, value)
        // Safe to log: saveSetting has checked the key and value, and every setting value is a fixed choice or a boolean.
        logInfo(`Changed the ${String(key)} setting to ${JSON.stringify(value)}`)
        nativeTheme.themeSource = savedSettings.theme
        if (savedSettings.refreshTrigger !== previousRefreshTrigger) await session.updateWatcher()
        if (savedSettings.gitSource !== previousGitSource) {
            sendToAllWindows(IPC_CHANNELS.gitCheckChanged, await session.checkGit())
        }
        return savedSettings
    })
    handle(IPC_CHANNELS.showLogs, showLogFile)
    handle(IPC_CHANNELS.logWindowError, (description) =>
        logError('Error in the window', requireNonEmptyString(description))
    )
    handle(IPC_CHANNELS.readUpdateStatus, () => updater.status())
    handle(IPC_CHANNELS.checkForUpdates, () => updater.check())
    handle(IPC_CHANNELS.downloadUpdate, () => updater.download())
    handle(IPC_CHANNELS.installUpdate, () => updater.install())
    handle(IPC_CHANNELS.readNotifications, () => notifications.list())
    handle(IPC_CHANNELS.raiseNotification, (severity, message, source) =>
        notifications.raise(requireSeverity(severity), requireNonEmptyString(message), {
            ...(source === undefined ? {} : { source: requireNonEmptyString(source) })
        })
    )
    handle(IPC_CHANNELS.resolveNotifications, (source) =>
        notifications.resolve(requireNonEmptyString(source))
    )
    handle(IPC_CHANNELS.dismissNotification, (id) => notifications.dismiss(requireCount(id)))
    handle(IPC_CHANNELS.dismissNotificationBanner, (id) => notifications.dismissBanner(requireCount(id)))
    handle(IPC_CHANNELS.dismissAllNotifications, () => notifications.dismissAll())
}
