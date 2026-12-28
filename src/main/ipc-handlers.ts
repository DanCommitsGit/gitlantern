import {
    app,
    BrowserWindow,
    clipboard,
    dialog,
    ipcMain,
    nativeTheme,
    shell,
    type IpcMainInvokeEvent,
    type OpenDialogOptions
} from 'electron'
import { existsSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { execa } from 'execa'
import { isIgnoreLine } from '../shared/gitignore-lines'
import { IPC_CHANNELS } from '../shared/gitlantern-api'
import { isOpenableFile } from '../shared/openable-files'
import { APP_WIDE_NOTIFICATION_SOURCES } from '../shared/notifications'
import { sendToAllWindows } from './broadcast'
import { readAboutDetails } from './about-details'
import type { EditorControl } from './editors/editor-control'
import { openNotificationSettings, showTestNotification } from './background-push/push-notifications'
import { editorRecentsOf, findInstalledEditors } from './editor-recents/editor-recents'
import {
    requireBoolean,
    requireChangedList,
    requireGitConfigChange,
    requireGitQuestionAnswer,
    requireTypedCommandOptions,
    requireBisectStep,
    requireTypedLogQuery,
    requireTypedCommandText,
    requireGitConfigChanges,
    requireConfigFileScope,
    requireUndoDirection,
    requireBranchComparison,
    requireBranchJoin,
    requireBranchJoinRequest,
    requireBranchName,
    requireStashReference,
    requireStashRequest,
    requireCommitHash,
    requireCommitMessage,
    requireCommitRequest,
    requireComparedCommits,
    requireConflictSide,
    requireCount,
    requireFileChange,
    requireFileSource,
    requireLogScope,
    requireMenuState,
    requireNonEmptyStrings,
    requirePatchRequest,
    requireNonEmptyString,
    requirePullMode,
    requireSeverity,
    requireString,
    requireStrings,
    requireBranchAtRequest,
    requireCommitReplay,
    requireRewriteKind,
    requireReflogEntries,
    requireReflogSource,
    requireResetRequest,
    requireRewriteRequest,
    requireDropRequest,
    requireRebaseListFrom,
    requireNamedPlace,
    requireRebaseRequest,
    requireRemainingCommitsRequest,
    requireCommand,
    requireSwitchTarget,
    requireRemoteName,
    requireRemoteUrl,
    requireTagName,
    requireTagRequest
} from './ipc-validation'
import { logError, logInfo, showLogFile } from './log'
import { setRebaseListChanged } from './close-questions'
import { ALLOWED_WHILE_COMMAND_RUNS } from './allowed-while-command-runs'
import { COMMAND_IS_RUNNING } from './command-is-running'
import { createSuggestionSource } from './typed-command/suggestion-source'
import { setDialogOpen } from './main-window'
import { readTypedLog } from './git/typed-log'
import { resolveCommandView } from './typed-command/resolve-command-view'
import type { Notifications } from './notifications'
import { describeGitConfigKey, readGitConfigDocs } from './git-config-descriptions'
import { readOpenSourceNotices } from './open-source-notices'
import type { RepositorySession } from './repository-session'
import { readSettings, saveSetting, type SettingsStore } from './settings'
import type { Updater } from './updater'
import { isSameOrigin } from './url-policy'
import type { AppMenuControl } from './app-menu'
import type { AppWindows } from './app-windows'

/** The window a message came from, with its repository session. `windowId` is the id of the window's webContents. */
interface SendingWindow {
    windowId: number
    window: BrowserWindow
    session: RepositorySession
}

const EDITOR_REPOSITORY_LIMIT = 20

/** The folder Open this version writes its copies to. */
export function versionCopiesFolder(): string {
    return join(app.getPath('temp'), 'GitLantern', 'versions')
}

function requireExistingFile(fullPath: string, path: string): string {
    if (!existsSync(fullPath)) throw new Error(`${path} isn't in the working tree`)
    return fullPath
}

async function openPath(fullPath: string, path: string): Promise<void> {
    if (!isOpenableFile(path)) {
        shell.showItemInFolder(fullPath)
        return
    }
    const failure = await shell.openPath(fullPath)
    if (failure !== '') throw new Error(`Couldn't open ${path}: ${failure}`)
}

async function openInTextEditor(path: string): Promise<void> {
    // macOS has no default app for a file without an extension, and -t picks the text editor.
    if (process.platform === 'darwin') {
        await execa('/usr/bin/open', ['-t', path])
        return
    }
    const failure = await shell.openPath(path)
    if (failure !== '') throw new Error(`Couldn't open ${path}: ${failure}`)
}

async function openFolder(folder: string): Promise<void> {
    const failure = await shell.openPath(folder)
    if (failure !== '') throw new Error(`Couldn't open ${folder}: ${failure}`)
}

async function choosePath(window: BrowserWindow, options: OpenDialogOptions): Promise<string | null> {
    const { canceled, filePaths } = await dialog.showOpenDialog(window, options)
    return canceled ? null : filePaths[0]
}

// A notification from an app-wide source shows in every window, and any other stays in the window that raised it.
function notificationWindowId(source: string | undefined, windowId: number): number | null {
    return source !== undefined && APP_WIDE_NOTIFICATION_SOURCES.includes(source) ? null : windowId
}

// The descriptions are a data file next to the app's other resources, which the app reads when one is asked for.
function configDocsPath(): string {
    return join(app.getAppPath(), 'resources', 'git-config-docs.json')
}

export function registerIpcHandlers(
    windows: AppWindows,
    settingsStore: SettingsStore,
    updater: Updater,
    notifications: Notifications,
    appMenu: AppMenuControl,
    editors: EditorControl,
    rendererUrl: string
): void {
    const { sessions, pushes } = windows
    let describeConfigKey: ((key: string) => string | null) | undefined
    const suggestions = createSuggestionSource(join(app.getAppPath(), 'resources', 'git-command-docs.json'))

    function handle(
        channel: string,
        handler: (sender: SendingWindow, ...values: unknown[]) => unknown
    ): void {
        ipcMain.handle(channel, async (event: IpcMainInvokeEvent, ...values: unknown[]) => {
            try {
                const origin = event.senderFrame?.origin
                if (origin === undefined || !isSameOrigin(origin, rendererUrl)) {
                    throw new Error('Rejected a message from another origin')
                }
                const window = BrowserWindow.fromWebContents(event.sender)
                if (window === null) throw new Error('Rejected a message from outside a window')
                const windowId = event.sender.id
                const session = sessions.get(windowId)
                if (session.isRunningCommand() && !ALLOWED_WHILE_COMMAND_RUNS.has(channel)) {
                    throw new Error(COMMAND_IS_RUNNING)
                }
                const handled = async (): Promise<unknown> =>
                    handler({ windowId, window, session }, ...values)
                // A typed command doesn't start while one of these is handled.
                const isAction =
                    !ALLOWED_WHILE_COMMAND_RUNS.has(channel) && channel !== IPC_CHANNELS.runTypedCommand
                return await (isAction ? session.whileActing(handled) : handled())
            } catch (error) {
                // The arguments can hold names, emails, paths and commit messages, so they stay out of the log.
                logError(`${channel} failed`, error)
                throw error
            }
        })
    }

    handle(IPC_CHANNELS.checkGit, ({ session }) => session.checkGit())
    handle(IPC_CHANNELS.checkInstalledGit, ({ session }) => session.checkInstalledGit())
    handle(IPC_CHANNELS.chooseGitLocation, async ({ window, session }) => {
        const gitPath = await choosePath(window, { properties: ['openFile'] })
        return gitPath === null ? null : session.useGitLocation(gitPath)
    })
    handle(IPC_CHANNELS.recentRepositories, ({ session }) => session.recentRepositories())
    handle(IPC_CHANNELS.readRecentRepositoryStatus, ({ session }, path) =>
        session.readRecentStatus(requireString(path))
    )
    handle(IPC_CHANNELS.removeRecentRepository, ({ session }, path) =>
        session.removeRecent(requireString(path))
    )
    handle(IPC_CHANNELS.relocateRecentRepository, ({ session }, path, folder) =>
        session.relocateRecent(requireString(path), requireString(folder))
    )
    handle(IPC_CHANNELS.openRecentRepositoryFolder, ({ session }, path) =>
        openFolder(session.requireRecent(requireString(path)))
    )
    handle(IPC_CHANNELS.openRepositoryFolder, ({ session }) => {
        const repositoryPath = session.openRepositoryPath()
        if (repositoryPath === null) throw new Error('No repository is open')
        return openFolder(repositoryPath)
    })
    handle(IPC_CHANNELS.readEditorChoices, (_sender, searchAgain) => editors.choices(searchAgain === true))
    handle(IPC_CHANNELS.chooseEditorProgram, async ({ window }) => {
        const programPath = await choosePath(window, {
            properties: ['openFile'],
            filters: process.platform === 'win32' ? [{ name: 'Programs', extensions: ['exe'] }] : []
        })
        if (programPath === null) return false
        await editors.chooseProgram(programPath)
        return true
    })
    handle(IPC_CHANNELS.openRepositoryInEditor, ({ session }) => {
        const repositoryPath = session.openRepositoryPath()
        if (repositoryPath === null) throw new Error('No repository is open')
        return editors.open(repositoryPath)
    })
    handle(IPC_CHANNELS.editorRecents, ({ session }) =>
        settingsStore.get('editorRecents')
            ? editorRecentsOf(
                  findInstalledEditors({
                      appDataPath: app.getPath('appData'),
                      localAppDataPath: process.env.LOCALAPPDATA ?? join(homedir(), 'AppData', 'Local'),
                      homePath: homedir()
                  }),
                  {
                      hiddenEditors: settingsStore.get('hiddenEditors'),
                      excludedPaths: session.recentRepositories().map((repository) => repository.path),
                      limit: EDITOR_REPOSITORY_LIMIT,
                      onReadFailure: (id, error) =>
                          logError(`Could not read the recent projects of ${id}`, error)
                  }
              )
            : []
    )
    handle(IPC_CHANNELS.chooseFolder, ({ window }) =>
        choosePath(window, { properties: ['openDirectory', 'createDirectory'] })
    )
    handle(IPC_CHANNELS.openRepository, ({ session }, folder) => session.open(requireString(folder)))
    handle(IPC_CHANNELS.openRepositoryInNewWindow, (_sender, folder) =>
        windows.openFolder(requireString(folder))
    )
    handle(IPC_CHANNELS.openStartupRepository, ({ windowId, session }) => {
        const startupRepository = sessions.takeStartupRepository(windowId)
        return startupRepository === null ? null : session.openStartup(startupRepository)
    })
    handle(IPC_CHANNELS.trustPendingRepository, ({ session }) => session.trustPending())
    handle(IPC_CHANNELS.createRepository, ({ session }, folder) => session.create(requireString(folder)))
    handle(IPC_CHANNELS.cloneRepository, ({ window, session }, url, parentFolder) =>
        session.clone(requireNonEmptyString(url), requireNonEmptyString(parentFolder), (line) => {
            if (!window.isDestroyed()) window.webContents.send(IPC_CHANNELS.cloneProgressChanged, line)
        })
    )
    handle(IPC_CHANNELS.cancelClone, ({ session }) => session.cancelClone())
    handle(IPC_CHANNELS.closeRepository, ({ session }) => session.close())
    handle(IPC_CHANNELS.readStatus, ({ session }) => session.readStatus())
    handle(IPC_CHANNELS.readBranches, ({ session }) => session.readBranches())
    handle(IPC_CHANNELS.readRemoteBranches, ({ session }) => session.readRemoteBranches())
    handle(IPC_CHANNELS.readNamedCommit, ({ session }, place) =>
        session.readNamedCommit(requireNamedPlace(place))
    )
    handle(IPC_CHANNELS.readBranchBase, ({ session }, branchName) =>
        session.readBranchBase(requireBranchName(branchName))
    )
    handle(IPC_CHANNELS.saveBranchListCollapsed, ({ session }, isCollapsed) =>
        session.saveBranchListCollapsed(requireBoolean(isCollapsed))
    )
    handle(IPC_CHANNELS.saveTagListCollapsed, ({ session }, isCollapsed) =>
        session.saveTagListCollapsed(requireBoolean(isCollapsed))
    )
    handle(IPC_CHANNELS.saveStashListCollapsed, ({ session }, isCollapsed) =>
        session.saveStashListCollapsed(requireBoolean(isCollapsed))
    )
    handle(IPC_CHANNELS.saveLogScope, ({ session }, scope) => session.saveLogScope(requireLogScope(scope)))
    handle(IPC_CHANNELS.readStashes, ({ session }) => session.readStashes())
    handle(IPC_CHANNELS.readRemotes, ({ session }) => session.readRemotes())
    handle(IPC_CHANNELS.isValidRemoteName, ({ session }, remoteName) =>
        session.isValidRemoteName(requireString(remoteName))
    )
    handle(IPC_CHANNELS.fetchRemote, ({ session }, remoteName) =>
        session.fetchRemote(requireRemoteName(remoteName))
    )
    handle(IPC_CHANNELS.addRemote, ({ session }, remoteName, url) =>
        session.addRemote(requireRemoteName(remoteName), requireRemoteUrl(url))
    )
    handle(IPC_CHANNELS.editRemote, ({ session }, remoteName, newName, newUrl) =>
        session.editRemote(
            requireRemoteName(remoteName),
            requireRemoteName(newName),
            requireRemoteUrl(newUrl)
        )
    )
    handle(IPC_CHANNELS.removeRemote, ({ session }, remoteName) =>
        session.removeRemote(requireRemoteName(remoteName))
    )
    handle(IPC_CHANNELS.saveRemoteListCollapsed, ({ session }, isCollapsed) =>
        session.saveRemoteListCollapsed(requireBoolean(isCollapsed))
    )
    handle(IPC_CHANNELS.readIgnoredPaths, ({ session }) => session.readIgnoredPaths())
    handle(IPC_CHANNELS.pushStash, ({ session }, request) => session.pushStash(requireStashRequest(request)))
    handle(IPC_CHANNELS.applyStash, ({ session }, stash) => session.applyStash(requireStashReference(stash)))
    handle(IPC_CHANNELS.popStash, ({ session }, stash) => session.popStash(requireStashReference(stash)))
    handle(IPC_CHANNELS.dropStash, ({ session }, stash) => session.dropStash(requireStashReference(stash)))
    handle(IPC_CHANNELS.dropAllStashes, ({ session }) => session.dropAllStashes())
    handle(IPC_CHANNELS.restoreFromStash, ({ session }, stash, change) =>
        session.restoreFromStash(requireStashReference(stash), requireFileChange(change))
    )
    handle(IPC_CHANNELS.readStashFiles, ({ session }, stashHash) =>
        session.readStashFiles(requireCommitHash(stashHash))
    )
    handle(IPC_CHANNELS.branchFromStash, ({ session }, stash, branchName) =>
        session.branchFromStash(requireStashReference(stash), requireBranchName(branchName))
    )
    handle(IPC_CHANNELS.isValidBranchName, ({ session }, branchName) =>
        session.isValidBranchName(requireString(branchName))
    )
    handle(IPC_CHANNELS.readTags, ({ session }) => session.readTags())
    handle(IPC_CHANNELS.isValidTagName, ({ session }, tagName) =>
        session.isValidTagName(requireString(tagName))
    )
    handle(IPC_CHANNELS.createTag, ({ session }, request) => session.createTag(requireTagRequest(request)))
    handle(IPC_CHANNELS.pushTag, async ({ windowId, session }, tagName) => {
        const name = requireTagName(tagName)
        const [record] = await pushes.run(
            windowId,
            () => session.describeTagPush(name),
            async () => [await session.pushTag(name)]
        )
        return record
    })
    handle(IPC_CHANNELS.deleteTag, ({ session }, tagName, alsoFromRemote) =>
        session.deleteTag(requireTagName(tagName), requireBoolean(alsoFromRemote))
    )
    handle(IPC_CHANNELS.saveCollapsedBranchGroups, ({ session }, groups) =>
        session.saveCollapsedBranchGroups(requireStrings(groups))
    )
    handle(IPC_CHANNELS.saveCommitDraft, ({ session }, repositoryPath, message) =>
        session.saveCommitDraft(requireString(repositoryPath), requireCommitMessage(message))
    )
    handle(IPC_CHANNELS.readDiff, ({ session }, change, staged, showLarge, ignoreWhitespace) =>
        session.readDiff(
            requireFileChange(change),
            requireBoolean(staged),
            requireBoolean(showLarge),
            requireBoolean(ignoreWhitespace)
        )
    )
    handle(IPC_CHANNELS.readRevisionCommit, ({ session }, revision) =>
        session.readRevisionCommit(requireString(revision))
    )
    handle(IPC_CHANNELS.readCommitLog, ({ session }, scope, search, skip, minimumCount) =>
        session.readCommitLog(
            requireLogScope(scope),
            requireString(search),
            requireCount(skip),
            requireCount(minimumCount)
        )
    )
    handle(IPC_CHANNELS.readCommitFiles, ({ session }, commitHash) =>
        session.readCommitFiles(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.readFileLog, ({ session }, path, fromCommit) =>
        session.readFileLog(
            requireNonEmptyString(path),
            fromCommit === null ? null : requireCommitHash(fromCommit)
        )
    )
    handle(IPC_CHANNELS.readReflog, ({ session }, source, limit) =>
        session.readReflog(requireReflogSource(source), limit === null ? null : requireCount(limit))
    )
    handle(IPC_CHANNELS.deleteReflogEntries, ({ session }, source, entries) =>
        session.deleteReflogEntries(requireReflogSource(source), requireReflogEntries(entries))
    )
    handle(IPC_CHANNELS.readOldStashes, ({ session }) => session.readOldStashes())
    handle(IPC_CHANNELS.restoreOldStash, ({ session }, commitHash) =>
        session.restoreOldStash(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.readFileBlame, ({ session }, path, commitHash, fromParent) =>
        session.readFileBlame(
            requireNonEmptyString(path),
            commitHash === null ? null : requireCommitHash(commitHash),
            requireBoolean(fromParent)
        )
    )
    handle(IPC_CHANNELS.readCommitDiff, ({ session }, commitHash, change, showLarge, ignoreWhitespace) =>
        session.readCommitDiff(
            requireCommitHash(commitHash),
            requireFileChange(change),
            requireBoolean(showLarge),
            requireBoolean(ignoreWhitespace)
        )
    )
    handle(IPC_CHANNELS.readComparisonSummary, ({ session }, comparison) =>
        session.readComparisonSummary(requireBranchComparison(comparison))
    )
    handle(IPC_CHANNELS.readComparedCommits, ({ session }, comparison, commits, skip, minimumCount) =>
        session.readComparedCommits(
            requireBranchComparison(comparison),
            requireComparedCommits(commits),
            requireCount(skip),
            requireCount(minimumCount)
        )
    )
    handle(
        IPC_CHANNELS.readComparedFileDiff,
        ({ session }, comparison, change, showLarge, ignoreWhitespace) =>
            session.readComparedFileDiff(
                requireBranchComparison(comparison),
                requireFileChange(change),
                requireBoolean(showLarge),
                requireBoolean(ignoreWhitespace)
            )
    )
    handle(IPC_CHANNELS.readFileSource, ({ session }, source) =>
        session.readFileSource(requireFileSource(source))
    )
    handle(IPC_CHANNELS.stageFiles, ({ session }, paths, allowConflictMarkers) =>
        session.stageFiles(requireNonEmptyStrings(paths), requireBoolean(allowConflictMarkers))
    )
    handle(IPC_CHANNELS.stageAll, ({ session }, allowConflictMarkers) =>
        session.stageAll(requireBoolean(allowConflictMarkers))
    )
    handle(IPC_CHANNELS.writeConflictFile, ({ session }, path, text) =>
        session.writeConflictFile(requireNonEmptyString(path), requireString(text))
    )
    handle(IPC_CHANNELS.checkoutConflictSide, ({ session }, paths, side) =>
        session.checkoutConflictSide(requireNonEmptyStrings(paths), requireConflictSide(side))
    )
    handle(IPC_CHANNELS.removeFiles, ({ session }, paths) =>
        session.removeFiles(requireNonEmptyStrings(paths))
    )
    handle(IPC_CHANNELS.continueOperation, ({ session }, summary, description) =>
        session.continueOperation(requireString(summary), requireString(description))
    )
    handle(IPC_CHANNELS.amendAndContinue, ({ session }, request) =>
        session.amendAndContinue(requireCommitRequest(request))
    )
    handle(IPC_CHANNELS.skipOperation, ({ session }) => session.skipOperation())
    handle(IPC_CHANNELS.abortOperation, ({ session }) => session.abortOperation())
    handle(IPC_CHANNELS.bisectStep, ({ session }, step) => session.bisectStep(requireBisectStep(step)))
    handle(IPC_CHANNELS.unstageFiles, ({ session }, paths) =>
        session.unstageFiles(requireNonEmptyStrings(paths))
    )
    handle(IPC_CHANNELS.unstageAll, ({ session }) => session.unstageAll())
    handle(IPC_CHANNELS.restoreFiles, ({ session }, paths) =>
        session.restoreFiles(requireNonEmptyStrings(paths))
    )
    handle(IPC_CHANNELS.applyPatch, ({ session }, request) =>
        session.applyPatch(requirePatchRequest(request))
    )
    handle(IPC_CHANNELS.commit, ({ session }, request) => session.commit(requireCommitRequest(request)))
    handle(IPC_CHANNELS.readLastCommit, ({ session }) => session.readLastCommit())
    handle(IPC_CHANNELS.readCommitTemplate, ({ session }) => session.readCommitTemplate())
    handle(IPC_CHANNELS.readDate, ({ session }, text) => session.readDate(requireNonEmptyString(text)))
    handle(IPC_CHANNELS.setBranchPushRemote, ({ session }, branchName, remote) =>
        session.setBranchPushRemote(requireBranchName(branchName), requireRemoteName(remote))
    )
    handle(IPC_CHANNELS.setBranchUpstream, ({ session }, branchName, upstream) =>
        session.setBranchUpstream(requireBranchName(branchName), requireBranchName(upstream))
    )
    handle(IPC_CHANNELS.fetch, ({ session }, isAskedByUser) => session.fetch(requireBoolean(isAskedByUser)))
    handle(IPC_CHANNELS.readTypedCommandContext, ({ session }) => session.typedCommands.readContext())
    handle(IPC_CHANNELS.readTypedCommandNames, ({ session }) =>
        suggestions.readCommands(session.typedCommands.repository())
    )
    handle(IPC_CHANNELS.readTypedCommandFlags, ({ session }, command, subcommand) =>
        suggestions.readFlags(
            session.typedCommands.repository(),
            requireNonEmptyString(command),
            subcommand === null ? null : requireNonEmptyString(subcommand)
        )
    )
    handle(IPC_CHANNELS.readTypedCommandArguments, ({ session }) =>
        suggestions.readNames(session.typedCommands.repository())
    )
    handle(IPC_CHANNELS.readCommandView, ({ session }, text) =>
        resolveCommandView(session.typedCommands.repository(), requireTypedCommandText(text))
    )
    handle(IPC_CHANNELS.readTypedLog, ({ session }, query, skip, minimumCount) =>
        readTypedLog(
            session.typedCommands.repository(),
            requireTypedLogQuery(query),
            requireCount(skip),
            requireCount(minimumCount)
        )
    )
    handle(IPC_CHANNELS.rememberTypedCommand, ({ session }, text) =>
        session.typedCommands.remember(requireTypedCommandText(text))
    )
    handle(IPC_CHANNELS.runTypedCommand, ({ session }, text, options) =>
        session.typedCommands.run(requireTypedCommandText(text), requireTypedCommandOptions(options))
    )
    handle(IPC_CHANNELS.cancelTypedCommandCheck, ({ session }) => session.typedCommands.cancelCheck())
    handle(IPC_CHANNELS.readTypedCommand, ({ session }) => session.typedCommands.readState())
    handle(IPC_CHANNELS.answerTypedCommand, ({ session }, id, text) =>
        session.typedCommands.answer(requireString(id), requireTypedCommandText(text))
    )
    handle(IPC_CHANNELS.endTypedCommandInput, ({ session }, id) =>
        session.typedCommands.endInput(requireString(id))
    )
    handle(IPC_CHANNELS.stopTypedCommand, ({ session }, id) => session.typedCommands.stop(requireString(id)))
    handle(IPC_CHANNELS.readGitQuestion, ({ windowId }) => windows.questionsOf(windowId).current())
    handle(IPC_CHANNELS.answerGitQuestion, ({ windowId }, id, answer) =>
        windows.questionsOf(windowId).answer(requireCount(id), requireGitQuestionAnswer(answer))
    )
    handle(IPC_CHANNELS.pull, ({ session }, mode, remote) =>
        session.pull(
            mode === null ? null : requirePullMode(mode),
            remote === undefined ? undefined : requireRemoteName(remote)
        )
    )
    handle(IPC_CHANNELS.readMergePreview, ({ session }, branchName) =>
        session.readMergePreview(requireBranchName(branchName))
    )
    handle(IPC_CHANNELS.joinBranch, ({ session }, request) =>
        session.joinBranch(requireBranchJoinRequest(request))
    )
    handle(IPC_CHANNELS.stashAndJoinBranch, ({ session }, request, overwrittenPaths) =>
        session.stashAndJoinBranch(requireBranchJoinRequest(request), requireStrings(overwrittenPaths))
    )
    handle(IPC_CHANNELS.abortBranchJoin, ({ session }, join) =>
        session.abortBranchJoin(requireBranchJoin(join))
    )
    handle(IPC_CHANNELS.push, async ({ windowId, session }, remote) => {
        const chosenRemote = remote === undefined ? undefined : requireNonEmptyString(remote)
        const [record] = await pushes.run(
            windowId,
            () => session.describePush(chosenRemote),
            async () => [await session.push(chosenRemote)]
        )
        return record
    })
    handle(IPC_CHANNELS.pullThenPush, ({ windowId, session }, mode) => {
        const pullMode = requirePullMode(mode)
        return pushes.run(
            windowId,
            () => session.describePush(),
            () => session.pullThenPush(pullMode)
        )
    })
    handle(IPC_CHANNELS.switchBranch, ({ session }, target) =>
        session.switchBranch(requireSwitchTarget(target))
    )
    handle(IPC_CHANNELS.stashAndSwitch, ({ session }, target, overwrittenPaths) =>
        session.stashAndSwitch(requireSwitchTarget(target), requireStrings(overwrittenPaths))
    )
    handle(IPC_CHANNELS.createBranch, ({ session }, branchName) =>
        session.createBranch(requireBranchName(branchName))
    )
    handle(IPC_CHANNELS.createBranchFrom, ({ session }, branchName, startBranchName) =>
        session.createBranchFrom(requireBranchName(branchName), requireBranchName(startBranchName))
    )
    handle(IPC_CHANNELS.readRemoteBranchOf, ({ session }, branchName) =>
        session.readRemoteBranchOf(requireBranchName(branchName))
    )
    handle(IPC_CHANNELS.renameBranch, ({ session }, branchName, newName) =>
        session.renameBranch(requireBranchName(branchName), requireBranchName(newName))
    )
    handle(IPC_CHANNELS.readBranchDeletion, ({ session }, branchName) =>
        session.readBranchDeletion(requireBranchName(branchName))
    )
    handle(IPC_CHANNELS.deleteBranch, ({ session }, branchName, force, alsoDeleteRemoteBranch) =>
        session.deleteBranch(
            requireBranchName(branchName),
            requireBoolean(force),
            requireBoolean(alsoDeleteRemoteBranch)
        )
    )
    handle(IPC_CHANNELS.createBranchAt, ({ session }, request) =>
        session.createBranchAt(requireBranchAtRequest(request))
    )
    handle(IPC_CHANNELS.replayCommit, ({ session }, replay, commitHash) =>
        session.replayCommit(requireCommitReplay(replay), requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.resetBranch, ({ session }, request) =>
        session.resetBranch(requireResetRequest(request))
    )
    handle(IPC_CHANNELS.readRewriteBlock, ({ session }, kind, commitHash) =>
        session.readRewriteBlock(requireRewriteKind(kind), requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.readRewriteDetails, ({ session }, commitHash) =>
        session.readRewriteDetails(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.rewordCommit, ({ session }, request) =>
        session.rewordCommit(requireRewriteRequest(request))
    )
    handle(IPC_CHANNELS.readDropDetails, ({ session }, commitHash) =>
        session.readDropDetails(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.readDropPreview, ({ session }, commitHash) =>
        session.readDropPreview(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.dropCommit, ({ session }, request) => session.dropCommit(requireDropRequest(request)))
    handle(IPC_CHANNELS.readRebaseList, ({ session }, from) =>
        session.readRebaseList(requireRebaseListFrom(from))
    )
    handle(IPC_CHANNELS.readRebasePreview, ({ session }, request) =>
        session.readRebasePreview(requireRebaseRequest(request))
    )
    handle(IPC_CHANNELS.runRebaseList, ({ session }, request) =>
        session.runRebaseList(requireRebaseRequest(request))
    )
    handle(IPC_CHANNELS.readRemainingCommits, ({ session }) => session.readRemainingCommits())
    handle(IPC_CHANNELS.saveRemainingCommits, ({ session }, request) =>
        session.saveRemainingCommits(requireRemainingCommitsRequest(request))
    )
    handle(IPC_CHANNELS.stopCommand, ({ session }) => session.stopCommand())
    handle(IPC_CHANNELS.runCommandAgain, ({ session }, command) =>
        session.runCommandAgain(requireCommand(command))
    )
    handle(IPC_CHANNELS.readCommandOutput, ({ session }) => session.readCommandOutput())
    handle(IPC_CHANNELS.readRecentCommands, ({ session }) => session.readRecentCommands())
    handle(IPC_CHANNELS.readSquashDetails, ({ session }, commitHash) =>
        session.readSquashDetails(requireCommitHash(commitHash))
    )
    handle(IPC_CHANNELS.squashCommit, ({ session }, request) =>
        session.squashCommit(requireRewriteRequest(request))
    )
    handle(IPC_CHANNELS.softResetLastCommit, ({ session }) => session.softResetLastCommit())
    handle(IPC_CHANNELS.splitCommit, ({ session }) => session.splitCommit())
    handle(IPC_CHANNELS.readUndoState, ({ session }) => session.readUndoState())
    handle(IPC_CHANNELS.undo, ({ session }, direction) => session.undo(requireUndoDirection(direction)))
    handle(IPC_CHANNELS.forcePush, async ({ windowId, session }, checkIncludes) => {
        const shouldCheckIncludes = requireBoolean(checkIncludes)
        const [record] = await pushes.run(
            windowId,
            () => session.describePush(),
            async () => [await session.forcePush(shouldCheckIncludes)]
        )
        return record
    })
    handle(IPC_CHANNELS.readRemoteOnlyCommits, ({ session }) => session.readRemoteOnlyCommits())
    handle(IPC_CHANNELS.readAuthors, ({ session }) => session.readAuthors())
    handle(IPC_CHANNELS.saveIdentity, ({ session }, name, email) =>
        session.saveIdentity(requireString(name), requireString(email))
    )
    handle(IPC_CHANNELS.readGitConfig, ({ session }) => session.readGitConfig())
    handle(IPC_CHANNELS.readGitConfigKeys, ({ session }) => session.readGitConfigKeys())
    handle(IPC_CHANNELS.readGitConfigDescription, (_sender, key) => {
        describeConfigKey ??= describeGitConfigKey(readGitConfigDocs(configDocsPath()))
        return describeConfigKey(requireNonEmptyString(key))
    })
    handle(IPC_CHANNELS.changeGitConfig, ({ session }, change) =>
        session.changeGitConfig(requireGitConfigChange(change))
    )
    handle(IPC_CHANNELS.saveSystemGitConfig, ({ session }, changes) =>
        session.saveSystemGitConfig(requireGitConfigChanges(changes))
    )
    handle(IPC_CHANNELS.openGitConfigFile, async ({ session }, scope) => {
        const path = await session.gitConfigFileToOpen(requireConfigFileScope(scope))
        await openInTextEditor(path)
    })
    handle(IPC_CHANNELS.copyText, (_sender, text) => clipboard.writeText(requireString(text)))
    handle(IPC_CHANNELS.copyFullPath, ({ session }, path) => {
        const fullPath = session.fullPathOf(requireNonEmptyString(path))
        clipboard.writeText(fullPath)
        return fullPath
    })
    handle(IPC_CHANNELS.openFile, ({ session }, path) => {
        const checkedPath = requireNonEmptyString(path)
        return openPath(requireExistingFile(session.fullPathOf(checkedPath), checkedPath), checkedPath)
    })
    handle(IPC_CHANNELS.showFileInFolder, ({ session }, path) => {
        const checkedPath = requireNonEmptyString(path)
        shell.showItemInFolder(requireExistingFile(session.fullPathOf(checkedPath), checkedPath))
    })
    handle(IPC_CHANNELS.addToGitignore, ({ session }, line) => {
        if (typeof line !== 'string' || !isIgnoreLine(line))
            throw new TypeError('Expected one line for .gitignore')
        return session.addToGitignore(line)
    })
    handle(IPC_CHANNELS.openFileVersion, async ({ session }, commitHash, path, fromParent) => {
        const checkedPath = requireNonEmptyString(path)
        const copyPath = await session.writeFileVersion(
            requireCommitHash(commitHash),
            checkedPath,
            requireBoolean(fromParent),
            versionCopiesFolder()
        )
        await openPath(copyPath, checkedPath)
    })
    handle(IPC_CHANNELS.readExistingPaths, ({ session }, paths) =>
        session.existingPaths(requireStrings(paths))
    )
    handle(IPC_CHANNELS.setDialogOpen, ({ window }, open) => {
        setDialogOpen(window, requireBoolean(open))
        appMenu.refresh()
    })
    handle(IPC_CHANNELS.setRebaseListChanged, ({ window }, changedList) =>
        setRebaseListChanged(window, requireChangedList(changedList))
    )
    handle(IPC_CHANNELS.setMenuState, ({ window }, state) =>
        appMenu.setState(window, requireMenuState(state))
    )
    handle(IPC_CHANNELS.runMenuItem, ({ window }, id) => appMenu.runItem(requireString(id), window))
    handle(IPC_CHANNELS.readOpenSourceNotices, () =>
        // The build writes the lists to out/notices, next to the bundled out/main folder that holds this code.
        readOpenSourceNotices(join(__dirname, '../notices'), {
            app: app.getVersion(),
            electron: process.versions.electron,
            configDocs: readGitConfigDocs(configDocsPath())
        })
    )
    handle(IPC_CHANNELS.readSettings, () => readSettings(settingsStore))
    handle(IPC_CHANNELS.saveSetting, async ({ session }, key, value) => {
        const previousGitSource = settingsStore.get('gitSource')
        const previousRefreshTrigger = settingsStore.get('refreshTrigger')
        const savedSettings = saveSetting(settingsStore, key, value)
        // Safe to log: saveSetting has checked the key and value, and every setting value is a fixed choice, a boolean or remote URL rules, which are patterns rather than URLs.
        logInfo(`Changed the ${String(key)} setting to ${JSON.stringify(value)}`)
        nativeTheme.themeSource = savedSettings.theme
        if (key === 'editor') {
            sendToAllWindows(IPC_CHANNELS.editorChoicesChanged, await editors.choices())
        }
        if (savedSettings.refreshTrigger !== previousRefreshTrigger) {
            await Promise.all(sessions.all().map((windowSession) => windowSession.updateWatcher()))
        }
        if (savedSettings.gitSource !== previousGitSource) {
            sendToAllWindows(IPC_CHANNELS.gitCheckChanged, await session.checkGit())
        }
        return savedSettings
    })
    handle(IPC_CHANNELS.readAboutDetails, ({ session }) => readAboutDetails(() => session.readGit()))
    handle(IPC_CHANNELS.showLogs, () => showLogFile())
    handle(IPC_CHANNELS.showTestNotification, () => showTestNotification())
    handle(IPC_CHANNELS.openNotificationSettings, () => openNotificationSettings())
    handle(IPC_CHANNELS.logWindowError, (_sender, description) =>
        logError('Error in the window', requireNonEmptyString(description))
    )
    handle(IPC_CHANNELS.readUpdateStatus, () => updater.status())
    handle(IPC_CHANNELS.checkForUpdates, () => updater.check())
    handle(IPC_CHANNELS.downloadUpdate, () => updater.download())
    // The installer closes the app as soon as it starts, so ask about running clones and changed rebase lists first.
    handle(IPC_CHANNELS.installUpdate, async ({ windowId }) => {
        // The installer would stop a running push.
        if (pushes.hasPushes()) {
            notifications.raise('warning', 'A push is still running. Update when the push has finished.', {
                windowId
            })
            return
        }
        if ((await windows.confirmQuit()) && !updater.install()) windows.withdrawQuitConfirmation()
    })
    handle(IPC_CHANNELS.readNotifications, ({ windowId }) => notifications.list(windowId))
    handle(IPC_CHANNELS.raiseNotification, ({ windowId }, severity, message, source) => {
        const checkedSource = source === undefined ? undefined : requireNonEmptyString(source)
        notifications.raise(requireSeverity(severity), requireNonEmptyString(message), {
            ...(checkedSource === undefined ? {} : { source: checkedSource }),
            windowId: notificationWindowId(checkedSource, windowId)
        })
    })
    handle(IPC_CHANNELS.resolveNotifications, ({ windowId }, source) => {
        const checkedSource = requireNonEmptyString(source)
        notifications.resolve(checkedSource, notificationWindowId(checkedSource, windowId))
    })
    handle(IPC_CHANNELS.dismissNotification, (_sender, id) => notifications.dismiss(requireCount(id)))
    handle(IPC_CHANNELS.dismissNotificationBanner, (_sender, id) =>
        notifications.dismissBanner(requireCount(id))
    )
    handle(IPC_CHANNELS.dismissAllNotifications, ({ windowId }) => notifications.dismissAll(windowId))
}
