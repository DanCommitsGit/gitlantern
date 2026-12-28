import type { MenuCommand } from '../shared/app-menus'
import { contextBridge, ipcRenderer, webUtils, type IpcRendererEvent } from 'electron'
import { IPC_CHANNELS, type GitCheck, type GitlanternApi } from '../shared/gitlantern-api'
import type { EditorChoices } from '../shared/editor-choice'
import type { Notification } from '../shared/notifications'
import type { GitQuestion } from '../shared/git-questions'
import type { UpdateStatus } from '../shared/update-types'
import type { CommandRecord } from '../shared/command-record'
import type { TypedCommandState } from '../shared/typed-command/typed-command-state'

const api: GitlanternApi = {
    platform: process.platform,
    checkGit: () => ipcRenderer.invoke(IPC_CHANNELS.checkGit),
    checkInstalledGit: () => ipcRenderer.invoke(IPC_CHANNELS.checkInstalledGit),
    chooseGitLocation: () => ipcRenderer.invoke(IPC_CHANNELS.chooseGitLocation),
    onGitCheck: (listener) => {
        const forward = (_event: IpcRendererEvent, check: GitCheck): void => listener(check)
        ipcRenderer.on(IPC_CHANNELS.gitCheckChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.gitCheckChanged, forward)
    },
    recentRepositories: () => ipcRenderer.invoke(IPC_CHANNELS.recentRepositories),
    readRecentRepositoryStatus: (path) => ipcRenderer.invoke(IPC_CHANNELS.readRecentRepositoryStatus, path),
    removeRecentRepository: (path) => ipcRenderer.invoke(IPC_CHANNELS.removeRecentRepository, path),
    relocateRecentRepository: (path, folder) =>
        ipcRenderer.invoke(IPC_CHANNELS.relocateRecentRepository, path, folder),
    openRecentRepositoryFolder: (path) => ipcRenderer.invoke(IPC_CHANNELS.openRecentRepositoryFolder, path),
    openRepositoryFolder: () => ipcRenderer.invoke(IPC_CHANNELS.openRepositoryFolder),
    readEditorChoices: (searchAgain) => ipcRenderer.invoke(IPC_CHANNELS.readEditorChoices, searchAgain),
    chooseEditorProgram: () => ipcRenderer.invoke(IPC_CHANNELS.chooseEditorProgram),
    onEditorChoices: (listener) => {
        const forward = (_event: IpcRendererEvent, choices: EditorChoices): void => listener(choices)
        ipcRenderer.on(IPC_CHANNELS.editorChoicesChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.editorChoicesChanged, forward)
    },
    openRepositoryInEditor: () => ipcRenderer.invoke(IPC_CHANNELS.openRepositoryInEditor),
    editorRecents: () => ipcRenderer.invoke(IPC_CHANNELS.editorRecents),
    chooseFolder: () => ipcRenderer.invoke(IPC_CHANNELS.chooseFolder),
    pathOfFile: (file) => webUtils.getPathForFile(file),
    openRepository: (folder) => ipcRenderer.invoke(IPC_CHANNELS.openRepository, folder),
    openRepositoryInNewWindow: (folder) => ipcRenderer.invoke(IPC_CHANNELS.openRepositoryInNewWindow, folder),
    openStartupRepository: () => ipcRenderer.invoke(IPC_CHANNELS.openStartupRepository),
    trustPendingRepository: () => ipcRenderer.invoke(IPC_CHANNELS.trustPendingRepository),
    createRepository: (folder) => ipcRenderer.invoke(IPC_CHANNELS.createRepository, folder),
    cloneRepository: (url, parentFolder) =>
        ipcRenderer.invoke(IPC_CHANNELS.cloneRepository, url, parentFolder),
    cancelClone: () => ipcRenderer.invoke(IPC_CHANNELS.cancelClone),
    onCloneProgress: (listener) => {
        const forward = (_event: IpcRendererEvent, line: string): void => listener(line)
        ipcRenderer.on(IPC_CHANNELS.cloneProgressChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.cloneProgressChanged, forward)
    },
    closeRepository: () => ipcRenderer.invoke(IPC_CHANNELS.closeRepository),
    stopCommand: () => ipcRenderer.invoke(IPC_CHANNELS.stopCommand),
    runCommandAgain: (command) => ipcRenderer.invoke(IPC_CHANNELS.runCommandAgain, command),
    readCommandOutput: () => ipcRenderer.invoke(IPC_CHANNELS.readCommandOutput),
    readRecentCommands: () => ipcRenderer.invoke(IPC_CHANNELS.readRecentCommands),
    onCommandProgress: (listener) => {
        const forward = (): void => listener()
        ipcRenderer.on(IPC_CHANNELS.commandProgressChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.commandProgressChanged, forward)
    },
    onRepositoryChanged: (listener) => {
        const forward = (): void => listener()
        ipcRenderer.on(IPC_CHANNELS.repositoryChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.repositoryChanged, forward)
    },
    readStatus: () => ipcRenderer.invoke(IPC_CHANNELS.readStatus),
    readBranches: () => ipcRenderer.invoke(IPC_CHANNELS.readBranches),
    readRemoteBranches: () => ipcRenderer.invoke(IPC_CHANNELS.readRemoteBranches),
    readNamedCommit: (place) => ipcRenderer.invoke(IPC_CHANNELS.readNamedCommit, place),
    readBranchBase: (branchName) => ipcRenderer.invoke(IPC_CHANNELS.readBranchBase, branchName),
    saveCollapsedBranchGroups: (groups) => ipcRenderer.invoke(IPC_CHANNELS.saveCollapsedBranchGroups, groups),
    saveCommitDraft: (repositoryPath, message) =>
        ipcRenderer.invoke(IPC_CHANNELS.saveCommitDraft, repositoryPath, message),
    saveBranchListCollapsed: (isCollapsed) =>
        ipcRenderer.invoke(IPC_CHANNELS.saveBranchListCollapsed, isCollapsed),
    saveTagListCollapsed: (isCollapsed) => ipcRenderer.invoke(IPC_CHANNELS.saveTagListCollapsed, isCollapsed),
    readDiff: (change, staged, showLarge, ignoreWhitespace) =>
        ipcRenderer.invoke(IPC_CHANNELS.readDiff, change, staged, showLarge, ignoreWhitespace),
    readRevisionCommit: (revision) => ipcRenderer.invoke(IPC_CHANNELS.readRevisionCommit, revision),
    readCommitLog: (scope, search, skip, minimumCount) =>
        ipcRenderer.invoke(IPC_CHANNELS.readCommitLog, scope, search, skip, minimumCount),
    readCommitFiles: (commitHash) => ipcRenderer.invoke(IPC_CHANNELS.readCommitFiles, commitHash),
    readFileLog: (path, fromCommit) => ipcRenderer.invoke(IPC_CHANNELS.readFileLog, path, fromCommit),
    readReflog: (source, limit) => ipcRenderer.invoke(IPC_CHANNELS.readReflog, source, limit),
    deleteReflogEntries: (source, entries) =>
        ipcRenderer.invoke(IPC_CHANNELS.deleteReflogEntries, source, entries),
    readOldStashes: () => ipcRenderer.invoke(IPC_CHANNELS.readOldStashes),
    restoreOldStash: (commitHash) => ipcRenderer.invoke(IPC_CHANNELS.restoreOldStash, commitHash),
    readFileBlame: (path, commitHash, fromParent) =>
        ipcRenderer.invoke(IPC_CHANNELS.readFileBlame, path, commitHash, fromParent),
    readCommitDiff: (commitHash, change, showLarge, ignoreWhitespace) =>
        ipcRenderer.invoke(IPC_CHANNELS.readCommitDiff, commitHash, change, showLarge, ignoreWhitespace),
    readComparisonSummary: (comparison) => ipcRenderer.invoke(IPC_CHANNELS.readComparisonSummary, comparison),
    readComparedCommits: (comparison, commits, skip, minimumCount) =>
        ipcRenderer.invoke(IPC_CHANNELS.readComparedCommits, comparison, commits, skip, minimumCount),
    readComparedFileDiff: (comparison, change, showLarge, ignoreWhitespace) =>
        ipcRenderer.invoke(
            IPC_CHANNELS.readComparedFileDiff,
            comparison,
            change,
            showLarge,
            ignoreWhitespace
        ),
    readFileSource: (source) => ipcRenderer.invoke(IPC_CHANNELS.readFileSource, source),
    stageFiles: (paths, allowConflictMarkers) =>
        ipcRenderer.invoke(IPC_CHANNELS.stageFiles, paths, allowConflictMarkers),
    stageAll: (allowConflictMarkers) => ipcRenderer.invoke(IPC_CHANNELS.stageAll, allowConflictMarkers),
    writeConflictFile: (path, text) => ipcRenderer.invoke(IPC_CHANNELS.writeConflictFile, path, text),
    checkoutConflictSide: (paths, side) => ipcRenderer.invoke(IPC_CHANNELS.checkoutConflictSide, paths, side),
    removeFiles: (paths) => ipcRenderer.invoke(IPC_CHANNELS.removeFiles, paths),
    continueOperation: (summary, description) =>
        ipcRenderer.invoke(IPC_CHANNELS.continueOperation, summary, description),
    amendAndContinue: (request) => ipcRenderer.invoke(IPC_CHANNELS.amendAndContinue, request),
    skipOperation: () => ipcRenderer.invoke(IPC_CHANNELS.skipOperation),
    abortOperation: () => ipcRenderer.invoke(IPC_CHANNELS.abortOperation),
    bisectStep: (step) => ipcRenderer.invoke(IPC_CHANNELS.bisectStep, step),
    unstageFiles: (paths) => ipcRenderer.invoke(IPC_CHANNELS.unstageFiles, paths),
    unstageAll: () => ipcRenderer.invoke(IPC_CHANNELS.unstageAll),
    restoreFiles: (paths) => ipcRenderer.invoke(IPC_CHANNELS.restoreFiles, paths),
    applyPatch: (request) => ipcRenderer.invoke(IPC_CHANNELS.applyPatch, request),
    commit: (request) => ipcRenderer.invoke(IPC_CHANNELS.commit, request),
    readLastCommit: () => ipcRenderer.invoke(IPC_CHANNELS.readLastCommit),
    readCommitTemplate: () => ipcRenderer.invoke(IPC_CHANNELS.readCommitTemplate),
    readDate: (text) => ipcRenderer.invoke(IPC_CHANNELS.readDate, text),
    fetch: (isAskedByUser) => ipcRenderer.invoke(IPC_CHANNELS.fetch, isAskedByUser),
    readTypedCommandContext: () => ipcRenderer.invoke(IPC_CHANNELS.readTypedCommandContext),
    readTypedCommandNames: () => ipcRenderer.invoke(IPC_CHANNELS.readTypedCommandNames),
    readTypedCommandFlags: (command, subcommand) =>
        ipcRenderer.invoke(IPC_CHANNELS.readTypedCommandFlags, command, subcommand),
    readTypedCommandArguments: () => ipcRenderer.invoke(IPC_CHANNELS.readTypedCommandArguments),
    readCommandView: (text) => ipcRenderer.invoke(IPC_CHANNELS.readCommandView, text),
    readTypedLog: (query, skip, minimumCount) =>
        ipcRenderer.invoke(IPC_CHANNELS.readTypedLog, query, skip, minimumCount),
    rememberTypedCommand: (text) => ipcRenderer.invoke(IPC_CHANNELS.rememberTypedCommand, text),
    runTypedCommand: (text, options) => ipcRenderer.invoke(IPC_CHANNELS.runTypedCommand, text, options),
    cancelTypedCommandCheck: () => ipcRenderer.invoke(IPC_CHANNELS.cancelTypedCommandCheck),
    readTypedCommand: () => ipcRenderer.invoke(IPC_CHANNELS.readTypedCommand),
    answerTypedCommand: (id, text) => ipcRenderer.invoke(IPC_CHANNELS.answerTypedCommand, id, text),
    endTypedCommandInput: (id) => ipcRenderer.invoke(IPC_CHANNELS.endTypedCommandInput, id),
    stopTypedCommand: (id) => ipcRenderer.invoke(IPC_CHANNELS.stopTypedCommand, id),
    onTypedCommandChanged: (listener) => {
        const forward = (_event: IpcRendererEvent, state: TypedCommandState): void => listener(state)
        ipcRenderer.on(IPC_CHANNELS.typedCommandChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.typedCommandChanged, forward)
    },
    onTypedCommandRecord: (listener) => {
        const forward = (_event: IpcRendererEvent, record: CommandRecord): void => listener(record)
        ipcRenderer.on(IPC_CHANNELS.typedCommandRecorded, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.typedCommandRecorded, forward)
    },
    readGitQuestion: () => ipcRenderer.invoke(IPC_CHANNELS.readGitQuestion),
    answerGitQuestion: (id, answer) => ipcRenderer.invoke(IPC_CHANNELS.answerGitQuestion, id, answer),
    onGitQuestion: (listener) => {
        const forward = (_event: IpcRendererEvent, question: GitQuestion | null): void => listener(question)
        ipcRenderer.on(IPC_CHANNELS.gitQuestionChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.gitQuestionChanged, forward)
    },
    pull: (mode, remote) => ipcRenderer.invoke(IPC_CHANNELS.pull, mode, remote),
    readMergePreview: (branchName) => ipcRenderer.invoke(IPC_CHANNELS.readMergePreview, branchName),
    joinBranch: (request) => ipcRenderer.invoke(IPC_CHANNELS.joinBranch, request),
    stashAndJoinBranch: (request, overwrittenPaths) =>
        ipcRenderer.invoke(IPC_CHANNELS.stashAndJoinBranch, request, overwrittenPaths),
    abortBranchJoin: (join) => ipcRenderer.invoke(IPC_CHANNELS.abortBranchJoin, join),
    push: (remote) => ipcRenderer.invoke(IPC_CHANNELS.push, remote),
    setBranchPushRemote: (branchName, remote) =>
        ipcRenderer.invoke(IPC_CHANNELS.setBranchPushRemote, branchName, remote),
    setBranchUpstream: (branchName, upstream) =>
        ipcRenderer.invoke(IPC_CHANNELS.setBranchUpstream, branchName, upstream),
    pullThenPush: (mode) => ipcRenderer.invoke(IPC_CHANNELS.pullThenPush, mode),
    switchBranch: (target) => ipcRenderer.invoke(IPC_CHANNELS.switchBranch, target),
    stashAndSwitch: (target, overwrittenPaths) =>
        ipcRenderer.invoke(IPC_CHANNELS.stashAndSwitch, target, overwrittenPaths),
    createBranch: (branchName) => ipcRenderer.invoke(IPC_CHANNELS.createBranch, branchName),
    createBranchFrom: (branchName, startBranchName) =>
        ipcRenderer.invoke(IPC_CHANNELS.createBranchFrom, branchName, startBranchName),
    readRemoteBranchOf: (branchName) => ipcRenderer.invoke(IPC_CHANNELS.readRemoteBranchOf, branchName),
    renameBranch: (branchName, newName) => ipcRenderer.invoke(IPC_CHANNELS.renameBranch, branchName, newName),
    readBranchDeletion: (branchName) => ipcRenderer.invoke(IPC_CHANNELS.readBranchDeletion, branchName),
    deleteBranch: (branchName, force, alsoDeleteRemoteBranch) =>
        ipcRenderer.invoke(IPC_CHANNELS.deleteBranch, branchName, force, alsoDeleteRemoteBranch),
    createBranchAt: (request) => ipcRenderer.invoke(IPC_CHANNELS.createBranchAt, request),
    replayCommit: (replay, commitHash) => ipcRenderer.invoke(IPC_CHANNELS.replayCommit, replay, commitHash),
    resetBranch: (request) => ipcRenderer.invoke(IPC_CHANNELS.resetBranch, request),
    readRewriteBlock: (kind, commitHash) =>
        ipcRenderer.invoke(IPC_CHANNELS.readRewriteBlock, kind, commitHash),
    readRewriteDetails: (commitHash) => ipcRenderer.invoke(IPC_CHANNELS.readRewriteDetails, commitHash),
    rewordCommit: (request) => ipcRenderer.invoke(IPC_CHANNELS.rewordCommit, request),
    readDropDetails: (commitHash) => ipcRenderer.invoke(IPC_CHANNELS.readDropDetails, commitHash),
    readDropPreview: (commitHash) => ipcRenderer.invoke(IPC_CHANNELS.readDropPreview, commitHash),
    dropCommit: (request) => ipcRenderer.invoke(IPC_CHANNELS.dropCommit, request),
    readRebaseList: (from) => ipcRenderer.invoke(IPC_CHANNELS.readRebaseList, from),
    readRebasePreview: (request) => ipcRenderer.invoke(IPC_CHANNELS.readRebasePreview, request),
    runRebaseList: (request) => ipcRenderer.invoke(IPC_CHANNELS.runRebaseList, request),
    readRemainingCommits: () => ipcRenderer.invoke(IPC_CHANNELS.readRemainingCommits),
    saveRemainingCommits: (request) => ipcRenderer.invoke(IPC_CHANNELS.saveRemainingCommits, request),
    readSquashDetails: (commitHash) => ipcRenderer.invoke(IPC_CHANNELS.readSquashDetails, commitHash),
    squashCommit: (request) => ipcRenderer.invoke(IPC_CHANNELS.squashCommit, request),
    softResetLastCommit: () => ipcRenderer.invoke(IPC_CHANNELS.softResetLastCommit),
    splitCommit: () => ipcRenderer.invoke(IPC_CHANNELS.splitCommit),
    readUndoState: () => ipcRenderer.invoke(IPC_CHANNELS.readUndoState),
    undo: (direction) => ipcRenderer.invoke(IPC_CHANNELS.undo, direction),
    forcePush: (checkIncludes) => ipcRenderer.invoke(IPC_CHANNELS.forcePush, checkIncludes),
    readRemoteOnlyCommits: () => ipcRenderer.invoke(IPC_CHANNELS.readRemoteOnlyCommits),
    readAuthors: () => ipcRenderer.invoke(IPC_CHANNELS.readAuthors),
    saveStashListCollapsed: (isCollapsed) =>
        ipcRenderer.invoke(IPC_CHANNELS.saveStashListCollapsed, isCollapsed),
    saveLogScope: (scope) => ipcRenderer.invoke(IPC_CHANNELS.saveLogScope, scope),
    readStashes: () => ipcRenderer.invoke(IPC_CHANNELS.readStashes),
    readRemotes: () => ipcRenderer.invoke(IPC_CHANNELS.readRemotes),
    isValidRemoteName: (remoteName) => ipcRenderer.invoke(IPC_CHANNELS.isValidRemoteName, remoteName),
    fetchRemote: (remoteName) => ipcRenderer.invoke(IPC_CHANNELS.fetchRemote, remoteName),
    addRemote: (remoteName, url) => ipcRenderer.invoke(IPC_CHANNELS.addRemote, remoteName, url),
    editRemote: (remoteName, newName, newUrl) =>
        ipcRenderer.invoke(IPC_CHANNELS.editRemote, remoteName, newName, newUrl),
    removeRemote: (remoteName) => ipcRenderer.invoke(IPC_CHANNELS.removeRemote, remoteName),
    saveRemoteListCollapsed: (isCollapsed) =>
        ipcRenderer.invoke(IPC_CHANNELS.saveRemoteListCollapsed, isCollapsed),
    readIgnoredPaths: () => ipcRenderer.invoke(IPC_CHANNELS.readIgnoredPaths),
    pushStash: (request) => ipcRenderer.invoke(IPC_CHANNELS.pushStash, request),
    applyStash: (stash) => ipcRenderer.invoke(IPC_CHANNELS.applyStash, stash),
    popStash: (stash) => ipcRenderer.invoke(IPC_CHANNELS.popStash, stash),
    dropStash: (stash) => ipcRenderer.invoke(IPC_CHANNELS.dropStash, stash),
    dropAllStashes: () => ipcRenderer.invoke(IPC_CHANNELS.dropAllStashes),
    restoreFromStash: (stash, change) => ipcRenderer.invoke(IPC_CHANNELS.restoreFromStash, stash, change),
    readStashFiles: (stashHash) => ipcRenderer.invoke(IPC_CHANNELS.readStashFiles, stashHash),
    branchFromStash: (stash, branchName) =>
        ipcRenderer.invoke(IPC_CHANNELS.branchFromStash, stash, branchName),
    isValidBranchName: (branchName) => ipcRenderer.invoke(IPC_CHANNELS.isValidBranchName, branchName),
    readTags: () => ipcRenderer.invoke(IPC_CHANNELS.readTags),
    isValidTagName: (tagName) => ipcRenderer.invoke(IPC_CHANNELS.isValidTagName, tagName),
    createTag: (request) => ipcRenderer.invoke(IPC_CHANNELS.createTag, request),
    pushTag: (tagName) => ipcRenderer.invoke(IPC_CHANNELS.pushTag, tagName),
    deleteTag: (tagName, alsoFromRemote) =>
        ipcRenderer.invoke(IPC_CHANNELS.deleteTag, tagName, alsoFromRemote),
    saveIdentity: (name, email) => ipcRenderer.invoke(IPC_CHANNELS.saveIdentity, name, email),
    readGitConfig: () => ipcRenderer.invoke(IPC_CHANNELS.readGitConfig),
    readGitConfigKeys: () => ipcRenderer.invoke(IPC_CHANNELS.readGitConfigKeys),
    readGitConfigDescription: (key) => ipcRenderer.invoke(IPC_CHANNELS.readGitConfigDescription, key),
    changeGitConfig: (change) => ipcRenderer.invoke(IPC_CHANNELS.changeGitConfig, change),
    saveSystemGitConfig: (changes) => ipcRenderer.invoke(IPC_CHANNELS.saveSystemGitConfig, changes),
    openGitConfigFile: (scope) => ipcRenderer.invoke(IPC_CHANNELS.openGitConfigFile, scope),
    copyText: (text) => ipcRenderer.invoke(IPC_CHANNELS.copyText, text),
    copyFullPath: (path) => ipcRenderer.invoke(IPC_CHANNELS.copyFullPath, path),
    openFile: (path) => ipcRenderer.invoke(IPC_CHANNELS.openFile, path),
    showFileInFolder: (path) => ipcRenderer.invoke(IPC_CHANNELS.showFileInFolder, path),
    readExistingPaths: (paths) => ipcRenderer.invoke(IPC_CHANNELS.readExistingPaths, paths),
    addToGitignore: (line) => ipcRenderer.invoke(IPC_CHANNELS.addToGitignore, line),
    openFileVersion: (commitHash, path, fromParent) =>
        ipcRenderer.invoke(IPC_CHANNELS.openFileVersion, commitHash, path, fromParent),
    setDialogOpen: (open) => ipcRenderer.invoke(IPC_CHANNELS.setDialogOpen, open),
    setRebaseListChanged: (changedList) => ipcRenderer.invoke(IPC_CHANNELS.setRebaseListChanged, changedList),
    setMenuState: (state) => ipcRenderer.invoke(IPC_CHANNELS.setMenuState, state),
    runMenuItem: (id) => ipcRenderer.invoke(IPC_CHANNELS.runMenuItem, id),
    onMenuCommand: (listener) => {
        const forward = (_event: IpcRendererEvent, command: MenuCommand): void => listener(command)
        ipcRenderer.on(IPC_CHANNELS.menuCommand, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.menuCommand, forward)
    },
    onZoomChanged: (listener) => {
        const forward = (_event: IpcRendererEvent, percent: number): void => listener(percent)
        ipcRenderer.on(IPC_CHANNELS.zoomChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.zoomChanged, forward)
    },
    readOpenSourceNotices: () => ipcRenderer.invoke(IPC_CHANNELS.readOpenSourceNotices),
    readAboutDetails: () => ipcRenderer.invoke(IPC_CHANNELS.readAboutDetails),
    readSettings: () => ipcRenderer.invoke(IPC_CHANNELS.readSettings),
    saveSetting: (key, value) => ipcRenderer.invoke(IPC_CHANNELS.saveSetting, key, value),
    showLogs: () => ipcRenderer.invoke(IPC_CHANNELS.showLogs),
    logWindowError: (description) => ipcRenderer.invoke(IPC_CHANNELS.logWindowError, description),
    showTestNotification: () => ipcRenderer.invoke(IPC_CHANNELS.showTestNotification),
    openNotificationSettings: () => ipcRenderer.invoke(IPC_CHANNELS.openNotificationSettings),
    readPushPopup: () => ipcRenderer.invoke(IPC_CHANNELS.readPushPopup),
    fitPushPopup: (height) => ipcRenderer.invoke(IPC_CHANNELS.fitPushPopup, height),
    closePushPopup: () => ipcRenderer.invoke(IPC_CHANNELS.closePushPopup),
    openFromPushPopup: () => ipcRenderer.invoke(IPC_CHANNELS.openFromPushPopup),
    readUpdateStatus: () => ipcRenderer.invoke(IPC_CHANNELS.readUpdateStatus),
    checkForUpdates: () => ipcRenderer.invoke(IPC_CHANNELS.checkForUpdates),
    downloadUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.downloadUpdate),
    installUpdate: () => ipcRenderer.invoke(IPC_CHANNELS.installUpdate),
    onUpdateStatus: (listener) => {
        const forward = (_event: IpcRendererEvent, status: UpdateStatus): void => listener(status)
        ipcRenderer.on(IPC_CHANNELS.updateStatusChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.updateStatusChanged, forward)
    },
    readNotifications: () => ipcRenderer.invoke(IPC_CHANNELS.readNotifications),
    raiseNotification: (severity, message, source) =>
        ipcRenderer.invoke(IPC_CHANNELS.raiseNotification, severity, message, source),
    resolveNotifications: (source) => ipcRenderer.invoke(IPC_CHANNELS.resolveNotifications, source),
    dismissNotification: (id) => ipcRenderer.invoke(IPC_CHANNELS.dismissNotification, id),
    dismissNotificationBanner: (id) => ipcRenderer.invoke(IPC_CHANNELS.dismissNotificationBanner, id),
    dismissAllNotifications: () => ipcRenderer.invoke(IPC_CHANNELS.dismissAllNotifications),
    onNotifications: (listener) => {
        const forward = (_event: IpcRendererEvent, notifications: Notification[]): void =>
            listener(notifications)
        ipcRenderer.on(IPC_CHANNELS.notificationsChanged, forward)
        return () => ipcRenderer.removeListener(IPC_CHANNELS.notificationsChanged, forward)
    }
}

contextBridge.exposeInMainWorld('api', api)
