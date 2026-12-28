import { existsSync } from 'node:fs'
import { readFile, rm, stat, writeFile } from 'node:fs/promises'
import { basename, dirname, isAbsolute, join, normalize, sep } from 'node:path'
import type { BranchComparison, ComparedCommits, ComparisonSummary } from '../shared/branch-comparison'
import { cloneDestination } from '../shared/clone-destination'
import type { CommitMessage } from '../shared/commit-message'
import {
    abortBranchJoinAction,
    abortOperationAction,
    bisectAction,
    addRemoteAction,
    branchJoinAction,
    cloneAction,
    commitAction,
    editRemoteActions,
    commitMessageText,
    continueOperationAction,
    isAmendNeeded,
    skipOperationAction,
    applyStashAction,
    branchFromStashAction,
    createBranchAction,
    commitReplayAction,
    createBranchAtAction,
    createBranchFromAction,
    dropAllStashesAction,
    dropStashAction,
    storeStashAction,
    resetAction,
    softResetLastCommitAction,
    splitCommitAction,
    createTagAction,
    deleteBranchAction,
    deleteRemoteBranchAction,
    deleteRemoteTagAction,
    deleteTagAction,
    fetchAction,
    fetchRemoteAction,
    forcePushAction,
    initAction,
    popStashAction,
    restoreFromStashAction,
    pushTagAction,
    removeRemoteAction,
    renameBranchAction,
    setUpstreamAction,
    saveIdentityActions,
    checkoutSideAction,
    removeFilesAction,
    stageAllAction,
    stageFilesAction,
    switchAction,
    unstageAllAction,
    unstageFilesAction,
    type BranchJoin,
    type BranchJoinRequest,
    type PatchRequest,
    type ConflictSide,
    type PullMode,
    type SwitchTarget,
    type BranchAtRequest,
    type CommitReplay,
    type GitAction,
    switchTargetLabel,
    type ResetRequest,
    type TagRequest
} from '../shared/git-actions'
import { splitCommitMessage } from '../shared/commit-message'
import { tagRemoteOf } from '../shared/remote-choice'
import type { CommitRequest, LastCommit } from '../shared/commit-options'
import { defaultPushRemoteOf, pushActionOf } from '../shared/publish-target'
import { pullActionOf, pulledBranchOf } from '../shared/pull-target'
import { branchPushRemoteActionOf } from '../shared/push-remote'
import type { PushTarget } from '../shared/push-outcome'
import { stashBeforeJoinAction, stashBeforeSwitchAction } from '../shared/stash-before-switch'
import type { CommandRecord } from '../shared/command-record'
import { pathsText } from '../shared/count-text'
import { shortHashOf } from '../shared/short-hash'
import type {
    DropPreview,
    DropRequest,
    DropResult,
    RewriteDetails,
    RewriteRequest,
    RewriteResult,
    SquashDetails
} from '../shared/rewrite-types'
import type { UndoDirection, UndoOutcome, UndoState } from '../shared/undo'
import type {
    BisectStep,
    BranchDeletion,
    BranchJoinResult,
    CloneResult,
    CommitReplayResult,
    AmendAndContinueResult,
    ContinueResult,
    GitCheck,
    Identity,
    MergePreview,
    PullResult,
    OpenedRepository,
    OpenResult,
    RecentRepository,
    RecentRepositoryStatus,
    StageResult,
    SwitchResult
} from '../shared/gitlantern-api'
import type {
    ConfigFileScope,
    DocumentedConfigKey,
    GitConfigChange,
    GitConfigSaveResult,
    GitConfigSnapshot
} from '../shared/git-config'
import type { Commit, CommitLogPage, CommitRef, FileBlame, FileLog, LogScope } from '../shared/history-types'
import type {
    Branch,
    FileChange,
    FileDiff,
    FileSource,
    Operation,
    Remote,
    RemoteBranch,
    RemoteOnlyCommits,
    RepositoryStatus,
    Stash,
    StashFiles,
    StashReference,
    TagList
} from '../shared/repository-types'
import { readBranchDeletion, readWorktreeOf } from './git/branch-deletion'
import { readMergePreview, readSquashMessage } from './git/branch-joins'
import { runPull } from './git/pull'
import { readComparisonSummary } from './git/branch-comparison'
import { isValidBranchName, readBranches, readRemoteBranches, readUpstream } from './git/branches'
import { readIgnoredFilesUnder, readIgnoredPaths } from './git/ignored-files'
import { pushStash } from './git/push-stash'
import { stashPatch } from './git/stash-patch'
import { planStash, type StashRequest } from '../shared/stash-plan'
import {
    readStashes,
    readStashHashAt,
    readStashTip,
    readStashUntrackedPaths,
    readStashIndexSetting,
    withRestageHelp
} from './git/stashes'
import { isValidRemoteName, readRemotes } from './git/remotes'
import { isValidTagName, readRemoteTagNames, readTags } from './git/tags'
import { readCommitFiles } from './git/commit-files'
import { readStashFiles } from './git/stash-files'
import { writeConflictFile } from './git/conflict-file'
import { findPathsWithConflictMarkers } from './git/conflict-markers'
import { readCommitLog, readComparedCommits, readRevisionCommit } from './git/commit-log'
import { readFileBlame } from './git/file-blame'
import { readFileLog } from './git/file-log'
import type { OldStashes, Reflog, ReflogEntryReference, ReflogSource } from '../shared/reflog-types'
import { readOldStashes } from './git/old-stashes'
import { deleteReflogEntries, readReflogMoves } from './git/reflog'
import { readGitFolders } from './git/git-folders'
import { readBisectTerms } from './git/bisect'
import { continueKeepingComments } from './git/continue-keeping-comments'
import { keepSplitFilesTracked } from './git/keep-split-files-tracked'
import { readIgnoredNames, withoutNamesInIndex } from './git/names-in-index'
import { messageFileOf, readStop } from './git/operation'
import { readCommitFileDiff, readComparedFileDiff, readFileDiff } from './git/file-diff'
import { readAuthors } from './git/authors'
import { readCommitTemplate } from './git/commit-template'
import { readLastCommit } from './git/last-commit'
import { readNamedCommit } from './git/read-named-commit'
import { readRemoteOnlyCommits } from './git/remote-only-commits'
import { rewordCommit } from './git/reword-commit'
import { dropCommit } from './git/drop-commit'
import { readDropPreview } from './git/drop-preview'
import { readRebaseList } from './git/read-rebase-list'
import { readRemainingCommits } from './git/read-remaining-commits'
import { saveRemainingCommits } from './git/save-remaining-commits'
import { keepQueuedSquash, readPausedMessage, readSkipBlock } from './git/queued-squash'
import type { RemainingCommits, RemainingCommitsRequest } from '../shared/remaining-commits'
import {
    findUnappliedMessage,
    MESSAGE_EDITOR,
    ADOPTED_FILE,
    MESSAGE_SETTINGS,
    readRebaseFolder,
    removeRebaseFiles,
    saveWaitingMessage
} from './git/rebase-messages'
import { readRebasePreview, runRebaseList } from './git/run-rebase-list'
import { runRebaseStep } from './git/rebase-step'
import { renewStoppedHandChanges, takeOutStoppedHandChanges } from './git/stopped-merge'
import { hasExecLeft, readTodo } from './git/rebase-todo'
import { whileGroupingCommands } from './git/command-groups'
import { commandEnvironment, stopCommand, withShownCommands } from './git/rebase-command'
import { doneFileOf, readLastCommand } from './git/running-command'
import { watchCommands } from './git/command-watcher'
import { queueCommand } from './git/run-again'
import { readGitFile } from './git/read-git-file'
import { hasCommands, type CommandOutput } from '../shared/rebase-command'
import { readAutostashedChanges, type StagedChanges } from './git/staged-changes'
import { readRewriteBlock, readRewriteDetails, readSquashDetails } from './git/rewrite-details'
import { squashCommit } from './git/squash-commit'
import { readParentHashes } from './git/squash-block'
import { readUpstreamTarget } from './git/upstream-target'
import { readGitDate } from './git/read-date'
import { findGitPath } from './git/find-git'
import { isSupportedGitVersion } from './git/git-version'
import { reportGitInfo } from './git/git-reports'
import { overwrittenPaths } from './git/overwritten-paths'
import { findRepositoryPrograms, type RepositoryProgram } from './git/repository-trust'
import { COMMAND_IS_RUNNING } from './command-is-running'
import { isTrusted, rememberTrust } from './trusted-programs'
import { TypedCommands } from './typed-command/typed-commands'
import type { AdministratorResult, RunAsAdministrator } from './administrator/administrator'
import { GitConfigEditor } from './git-config-editor'
import { readBranchBase } from './git/branch-base'
import { readPushRemoteSettings, readRepositoryStatus } from './git/repository-status'
import { applyPatch } from './git/apply-patch'
import { readStatusSummary } from './git/status-summary'
import { restoreFiles, type MoveToTrash } from './git/restore-files'
import { appendToGitignore, existingPaths, resolveInsideFolder } from './repository-files'
import { readFileSource } from './git/file-contents'
import { readFileVersion } from './git/file-version'
import { removeOldVersionCopies, writeVersionCopy } from './version-copies'
import { runAction } from './git/run-action'
import { NOT_ASKING, type RemoteCommands } from './git-questions/asker'
import { includedGit } from './git/included-git'
import { runGit, type Git, type GitRepository } from './git/run-git'
import { watchFolders } from './repository-watcher'
import { UndoHistory, type RecordOptions } from './undo/undo-history'
import {
    BRANCH_SCOPE,
    REMOTE_SETTINGS_SCOPE,
    everythingScope,
    filesScope,
    STAGING_SCOPE,
    STASH_LIST_SCOPE,
    TAG_SCOPE
} from './undo/undo-scopes'
import type { SettingsStore } from './settings'
import type { RewriteBlock, RewriteKind } from '../shared/rewrite-blocks'
import { hasCommitOption } from '../shared/commit-options'
import type {
    RebaseList,
    RebaseListFrom,
    RebasePlace,
    RebasePreview,
    RebaseRequest,
    RebaseResult
} from '../shared/rebase-list'
import type { NamedCommit } from '../shared/gitlantern-api'
import type { WindowPlacement } from './window-placement'
import type { TypedCommandState } from '../shared/typed-command/typed-command-state'

const MAX_RECENT_REPOSITORIES = 20
const MAX_RECENT_COMMANDS = 10

export interface AppData {
    // Most recently opened first.
    recentRepositories: string[]
    // Repository path to when it was last opened, in milliseconds since 1970.
    recentOpenTimes: Record<string, number>
    // Repository path to a fingerprint of the programs the user trusted.
    trustedPrograms: Record<string, string>
    gitLocation: string | null
    // The repositories open in a window when the app last quit, one per window.
    openRepositories: string[]
    // Repository path to the branch groups collapsed in the repository sidebar.
    collapsedBranchGroups: Record<string, string[]>
    // The repositories whose Branches section is collapsed in the repository sidebar.
    collapsedBranchLists: string[]
    // The repositories whose Tags section is collapsed in the repository sidebar.
    collapsedTagLists: string[]
    // The repositories whose Stashes section is collapsed in the repository sidebar.
    collapsedStashLists: string[]
    // The repositories whose Remotes section is collapsed in the repository sidebar.
    collapsedRemoteLists: string[]
    // Commit form text not yet committed, by repository path. An empty draft is removed.
    commitDrafts: Record<string, CommitMessage>
    // Repository path to the message about a push that failed after its window was closed. A push that works removes it.
    pushFailures: Record<string, string>
    // Repository path to the commands run there during a rebase, newest first.
    recentCommands: Record<string, string[]>
    // Repository path to the commands typed there, newest first.
    recentTypedCommands: Record<string, string[]>
    // Repository path to where its window last was.
    windowPlacements: Record<string, WindowPlacement>
    // Where the last used window was.
    lastWindowPlacement: WindowPlacement | null
    // Repository path to the commits History shows there, when not those of all branches.
    logScopes: Record<string, LogScope>
    // The program the user chose as an editor. Only the main process sets it, from a file dialog.
    editorProgram: { path: string; name: string } | null
}

export interface AppDataStore {
    get<Key extends keyof AppData>(key: Key): AppData[Key]
    set<Key extends keyof AppData>(key: Key, value: AppData[Key]): void
}

export interface RepositoryChangeListener {
    // A rebase started or finished a command.
    onCommandProgress?(): void
    // A step of a rebase with commands is over. `command` is the last one it ran.
    onCommandsEnd?(command: CommandOutput): void
    // A typed command started, changed or ended.
    onTypedCommandChanged?(state: TypedCommandState): void
    // A typed command is over. Called once, for the command history.
    onTypedCommandRecord?(record: CommandRecord): void
    onChange(): void
    onError(error: unknown): void
}

/** The git in use, shared by every session so a check or a new git location applies to every window. */
export interface GitInUse {
    git: Git | null
}

/** How a session reaches the other windows. */
export interface WindowLink {
    /** Brings forward another window that shows `repositoryPath` and returns true, or returns false when none does. */
    showInOtherWindow(repositoryPath: string): boolean
    /** Runs after this session opens or closes a repository. */
    onRepositoryChanged(): void
    /** Runs after this session saves the recent list. */
    onRecentRepositoriesChanged?(): void
}

/** The top folder of the repository containing `path` (a folder or file), or why there is none. */
export async function readRepositoryTop(
    git: Git,
    path: string
): Promise<
    | { kind: 'repository'; path: string }
    | Extract<OpenResult, { kind: 'not-a-repository' | 'folder-not-found' | 'failed' }>
> {
    const pathStats = await stat(path).catch((error: NodeJS.ErrnoException) =>
        error.code === 'ENOENT' || error.code === 'ENOTDIR' ? 'not-found' : null
    )
    if (pathStats === 'not-found') return { kind: 'folder-not-found', folder: path }
    const isFile = pathStats?.isFile() === true
    const folder = isFile ? dirname(path) : path
    // Git's messages are translated, and this one is matched below.
    const topLevelResult = await runGit({
        ...git,
        repositoryPath: folder,
        gitArguments: ['rev-parse', '--show-toplevel'],
        environment: { LC_ALL: 'C' }
    })
    if (topLevelResult.exitCode !== 0) {
        const message = topLevelResult.stderr.toString().trim()
        return message.includes('not a git repository')
            ? { kind: 'not-a-repository', folder, message }
            : { kind: 'failed', message }
    }
    return { kind: 'repository', path: normalize(topLevelResult.stdout.toString().trim()) }
}

async function checkGitAt(git: Git): Promise<GitCheck> {
    try {
        const result = await runGit({ ...git, gitArguments: ['--version'] })
        const versionOutput = result.stdout.toString().trim()
        const version = versionOutput.replace(/^git version /, '')
        if (!isSupportedGitVersion(versionOutput)) {
            reportGitInfo(`Git ${version} at ${git.gitPath} is too old`)
            return { state: 'too-old', version }
        }
        reportGitInfo(`Git ${version} at ${git.gitPath} works`)
        return { state: 'ok', version, path: git.gitPath }
    } catch {
        reportGitInfo(`Git at ${git.gitPath} could not be run`)
        return { state: 'missing' }
    }
}

async function refuseToTrash(): Promise<void> {
    throw new Error('Moving files to the trash is not available')
}

async function refuseToRunAsAdministrator(): Promise<AdministratorResult> {
    throw new Error('Running as administrator is not available')
}

export class RepositorySession {
    private repositoryPath: string | null = null
    private pendingTrust: { path: string; programs: RepositoryProgram[] } | null = null
    // finished resolves after git stops and any removal of the clone's folder has been tried.
    private runningClone: { abortController: AbortController; finished: Promise<void> } | null = null
    // Set while git runs a rebase that has a command, when nothing else may change the repository. `finished`
    // resolves once git has stopped or finished.
    private commandRun: { finished: Promise<void> } | null = null
    private stopWatching: (() => void) | null = null
    // Counts the calls to updateWatcher, so a call that finishes after a newer one began starts no watcher.
    private latestWatcherUpdate = 0
    // The tags the tag remote had at the last successful fetch, push or remote tag change; null before one, or when the remote
    // couldn't be reached.
    private remoteTags: { remote: string; names: Set<string> } | null = null
    // The actions Undo can take back and Redo can do again, emptied when the repository closes.
    private readonly undoHistory = new UndoHistory()
    // The requests from the window that are being handled and can change something.
    private actionCount = 0
    /** The commands typed in this session's repository. */
    readonly typedCommands: TypedCommands
    // readBranchBase's answer for each branch, emptied when the repository closes.
    private readonly branchBases = new Map<string, Promise<CommitRef | null>>()
    private readonly gitConfig = new GitConfigEditor({
        git: () => this.requireGit(),
        repositoryPath: () => this.repositoryPath,
        beforeRepositoryConfigWrite: () => this.trustProgramsAfterConfigWrite(),
        installedGitPath: () => this.installedGitPath(),
        runAsAdministrator: (commands) => this.runAsAdministrator(commands),
        systemFileCreated: async () => {
            await this.checkGit()
        }
    })

    /**
     * Without `changeListener`, the open repository is never watched. Without `createAsker`, git's questions fail the
     * command that asks them.
     */
    constructor(
        private readonly store: AppDataStore,
        private readonly settings: Pick<SettingsStore, 'get'>,
        private readonly changeListener?: RepositoryChangeListener,
        private readonly moveToTrash: MoveToTrash = refuseToTrash,
        private readonly gitInUse: GitInUse = { git: null },
        private readonly windowLink?: WindowLink,
        private readonly runAsAdministrator: RunAsAdministrator = refuseToRunAsAdministrator,
        private readonly createAsker?: () => RemoteCommands
    ) {
        this.typedCommands = new TypedCommands({
            repository: () => this.requireRepository(),
            readStatus: () => this.readStatus(),
            isBusy: () => this.actionCount > 0 || this.commandRun !== null || this.runningClone !== null,
            remoteCommands: () => this.remoteCommands(),
            readRemoteTags: (commands) => this.readRemoteTags(commands),
            store,
            settings,
            undoHistory: this.undoHistory,
            listener: changeListener
        })
    }

    /** Runs a request that can change something, during which no typed command starts. */
    async whileActing<Result>(action: () => Promise<Result>): Promise<Result> {
        this.actionCount++
        try {
            return await action()
        } finally {
            this.actionCount--
        }
    }

    openRepositoryPath(): string | null {
        return this.repositoryPath
    }

    isCloning(): boolean {
        return this.runningClone !== null
    }

    /** Uses the git that the gitSource setting picks. If that git is missing or too old, no git is in use. */
    async checkGit(): Promise<GitCheck> {
        // A reloaded window checks git while the command it started still runs with the git in use.
        if (this.hasStartedCommand() && this.gitInUse.git !== null) return checkGitAt(this.gitInUse.git)
        const git = await this.gitFromSettings()
        if (git === null) {
            reportGitInfo('No git was found')
            this.gitInUse.git = null
            return { state: 'missing' }
        }

        const check = await checkGitAt(git)
        this.gitInUse.git = check.state === 'ok' ? git : null
        return check
    }

    /** Checks the git in use, or the one the settings point to, without switching git. */
    async readGit(): Promise<GitCheck> {
        const git = this.gitInUse.git ?? (await this.gitFromSettings())
        return git === null ? { state: 'missing' } : checkGitAt(git)
    }

    /** Checks the installed git without switching to it. */
    async checkInstalledGit(): Promise<GitCheck> {
        const installedGitPath = this.installedGitPath()
        return installedGitPath === null ? { state: 'missing' } : checkGitAt({ gitPath: installedGitPath })
    }

    /** Saves `gitPath` as the installed git when it works, and switches to it when the installed git is in use. */
    async useGitLocation(gitPath: string): Promise<GitCheck> {
        const check = await checkGitAt({ gitPath })
        if (check.state === 'ok') {
            this.store.set('gitLocation', gitPath)
            if (this.settings.get('gitSource') === 'installed') this.gitInUse.git = { gitPath }
        }
        return check
    }

    private async gitFromSettings(): Promise<Git | null> {
        const installedGitPath = this.installedGitPath()
        if (this.settings.get('gitSource') === 'included') return includedGit(installedGitPath)
        return installedGitPath === null ? null : { gitPath: installedGitPath }
    }

    private installedGitPath(): string | null {
        return this.store.get('gitLocation') ?? findGitPath()
    }

    recentRepositories(): RecentRepository[] {
        const openTimes = this.store.get('recentOpenTimes')
        return this.store
            .get('recentRepositories')
            .map((path) => ({ path, name: basename(path), openedAt: openTimes[path] ?? null }))
    }

    /** Returns `path` when it is in the recent list, and throws otherwise. */
    requireRecent(path: string): string {
        if (!this.store.get('recentRepositories').includes(path)) throw new Error('Not a recent repository')
        return path
    }

    async readRecentStatus(path: string): Promise<RecentRepositoryStatus> {
        const repositoryPath = this.requireRecent(path)
        if (!existsSync(repositoryPath)) return { kind: 'missing' }
        const repository = { ...this.requireGit(), repositoryPath }
        try {
            // git status can run programs from the repository's settings, such as core.fsmonitor.
            if (!isTrusted(this.store, repositoryPath, await findRepositoryPrograms(repository))) {
                return { kind: 'unknown' }
            }
            return { kind: 'read', summary: await readStatusSummary(repository) }
        } catch {
            return { kind: 'unknown' }
        }
    }

    removeRecent(path: string): void {
        this.saveRecent(this.store.get('recentRepositories').filter((recentPath) => recentPath !== path))
    }

    /** Takes `path` off the recent list when `folder` is in a different repository. The caller opens that repository next. */
    async relocateRecent(path: string, folder: string): Promise<void> {
        const recentPath = this.requireRecent(path)
        const top = await readRepositoryTop(this.requireGit(), folder)
        if (top.kind === 'repository' && top.path !== recentPath) this.removeRecent(recentPath)
    }

    private saveRecent(paths: string[], openedPath: string | null = null): void {
        const openTimes = this.store.get('recentOpenTimes')
        this.store.set('recentRepositories', paths)
        this.store.set(
            'recentOpenTimes',
            Object.fromEntries(
                paths.flatMap((path) => {
                    const openedAt = path === openedPath ? Date.now() : openTimes[path]
                    return openedAt === undefined ? [] : [[path, openedAt]]
                })
            )
        )
        this.windowLink?.onRecentRepositoriesChanged?.()
    }

    /**
     * Opens the repository a window starts with. While a command runs, only returns the open repository, so that a
     * reloaded window gets it back without ending the command.
     */
    async openStartup(folder: string): Promise<OpenResult> {
        if (!this.hasStartedCommand()) return this.open(folder)
        if (folder !== this.repositoryPath) throw new Error(COMMAND_IS_RUNNING)
        return { kind: 'opened', repository: await this.describeRepository(folder) }
    }

    async open(folder: string): Promise<OpenResult> {
        const git = this.requireGit()
        const top = await readRepositoryTop(git, folder)
        // This window keeps its repository when another window comes forward instead.
        if (top.kind === 'repository' && this.windowLink?.showInOtherWindow(top.path)) {
            return { kind: 'shown-in-other-window' }
        }
        this.close()
        if (top.kind !== 'repository') return top

        const repositoryPath = top.path
        const programs = await findRepositoryPrograms({ ...git, repositoryPath })
        if (!isTrusted(this.store, repositoryPath, programs)) {
            this.pendingTrust = { path: repositoryPath, programs }
            return { kind: 'needs-trust', path: repositoryPath, programs }
        }

        return this.finishOpening(repositoryPath)
    }

    async trustPending(): Promise<OpenResult> {
        if (this.pendingTrust === null) throw new Error('No repository is waiting to be trusted')

        const { path, programs } = this.pendingTrust
        this.pendingTrust = null
        // Another window may have opened the repository while this one waited for the answer.
        if (this.windowLink?.showInOtherWindow(path)) return { kind: 'shown-in-other-window' }
        rememberTrust(this.store, path, programs)
        return this.finishOpening(path)
    }

    async create(folder: string): Promise<{ result: OpenResult; record: CommandRecord | null }> {
        const result = await this.open(folder)
        if (result.kind !== 'not-a-repository') return { result, record: null }

        const record = await runAction({ ...this.requireGit(), repositoryPath: folder }, initAction())
        return record.exitCode === 0
            ? { result: await this.open(folder), record }
            : { result: { kind: 'failed', message: record.output }, record }
    }

    async clone(url: string, parentFolder: string, onProgress: (line: string) => void): Promise<CloneResult> {
        const git = this.requireGit()
        if (!isAbsolute(parentFolder)) throw new Error('Expected a full folder path')
        const destination = cloneDestination(url, parentFolder, sep)
        if (destination === null) throw new Error('The URL has no repository name')
        if (this.runningClone !== null) throw new Error('A clone is already running')

        // Only a folder this clone created is removed when it fails or is cancelled.
        const existedBefore = existsSync(destination)
        const abortController = new AbortController()
        const { promise: finished, resolve: markFinished } = Promise.withResolvers<void>()
        this.runningClone = { abortController, finished }

        let record: CommandRecord | null = null
        let notRemovedMessage: string | null = null
        try {
            record = await this.remoteCommands().run(git, cloneAction(url, destination), {
                signal: abortController.signal,
                onProgress,
                // A large repository can take longer than any fixed limit, and the user can cancel.
                timeoutMilliseconds: 0
            })
        } catch (error) {
            if (!abortController.signal.aborted) throw error
        } finally {
            if (record?.exitCode !== 0 && !existedBefore) {
                try {
                    await rm(destination, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 })
                } catch {
                    notRemovedMessage = `The folder couldn't be removed: ${destination}`
                }
            }
            this.runningClone = null
            markFinished()
        }

        if (record === null) {
            return notRemovedMessage === null
                ? { kind: 'cancelled' }
                : { kind: 'failed', message: notRemovedMessage }
        }
        if (record.exitCode !== 0) {
            const message = [record.output, notRemovedMessage].filter((part) => part !== null).join('\n\n')
            return { kind: 'failed', message }
        }
        // The command ran, so it is returned for the history even when the new repository can't be opened.
        const result = await this.open(destination).catch((error: unknown): OpenResult => ({
            kind: 'failed',
            message: error instanceof Error ? error.message : String(error)
        }))
        return { kind: 'cloned', result, record }
    }

    cancelClone(): void {
        this.runningClone?.abortController.abort()
    }

    /** Cancels the running clone and resolves once its cleanup is over. Returns null when no clone is running. */
    stopClone(): Promise<void> | null {
        if (this.runningClone === null) return null

        const { finished } = this.runningClone
        this.cancelClone()
        return finished
    }

    close(): void {
        void this.forgetRepository()
        this.windowLink?.onRepositoryChanged()
    }

    /**
     * Stops watching and cancels any clone, for a window that is closing. Unlike close, it leaves the saved list of
     * open repositories alone. Resolves once the clone's cleanup is over.
     */
    dispose(): Promise<void> {
        const typedCommandOver = this.forgetRepository()
        return Promise.all([this.stopClone(), typedCommandOver]).then(() => undefined)
    }

    // Resolves once a typed command that was running is over.
    private forgetRepository(): Promise<void> {
        const typedCommandOver = this.typedCommands.forget()
        this.repositoryPath = null
        this.pendingTrust = null
        this.remoteTags = null
        this.undoHistory.clear()
        this.branchBases.clear()
        void this.updateWatcher()
        return typedCommandOver
    }

    /** Watches the open repository while the refreshTrigger setting is 'repository-change', and stops otherwise. */
    async updateWatcher(): Promise<void> {
        const update = ++this.latestWatcherUpdate
        this.stopWatching?.()
        this.stopWatching = null

        const { changeListener, repositoryPath } = this
        if (
            changeListener === undefined ||
            repositoryPath === null ||
            this.settings.get('refreshTrigger') !== 'repository-change'
        ) {
            return
        }
        let gitFolders: string[]
        try {
            gitFolders = await readGitFolders(this.requireRepository())
        } catch (error) {
            changeListener.onError(error)
            return
        }
        if (update !== this.latestWatcherUpdate) return
        this.stopWatching = watchFolders(
            [repositoryPath, ...gitFolders],
            // A typed command's changes are read once, when it ends.
            () => {
                if (!this.typedCommands.isChanging()) changeListener.onChange()
            },
            (error) => changeListener.onError(error)
        )
    }

    async readStatus(): Promise<RepositoryStatus> {
        const read = await readRepositoryStatus(this.requireRepository())
        const status = this.typedCommands.isChanging() ? { ...read, isTypedCommandRunning: true } : read
        const { operation } = status
        if (this.commandRun === null || operation?.kind !== 'rebase' || operation.running) return status
        // Between two commands, git's files look like a stop.
        const running = { command: null }
        return { ...status, operation: { ...operation, pause: undefined, running } }
    }

    /** Whether a rebase command or a typed command that changes something runs. */
    isRunningCommand(): boolean {
        return this.commandRun !== null || this.typedCommands.isChanging()
    }

    // Also true for a typed command that only reads, which closing the repository would end.
    private hasStartedCommand(): boolean {
        return this.commandRun !== null || this.typedCommands.hasStarted()
    }

    isRunningRebaseCommand(): boolean {
        return this.commandRun !== null
    }

    private async whileRunningCommands<Result>(
        repository: GitRepository,
        run: () => Promise<Result>
    ): Promise<Result> {
        const [gitFolder] = await readGitFolders(repository)
        let finish = (): void => {}
        this.commandRun = { finished: new Promise((resolve) => (finish = resolve)) }
        const stopWatching = watchCommands(gitFolder, () => this.changeListener?.onCommandProgress?.())
        try {
            return await run()
        } finally {
            stopWatching()
            this.commandRun = null
            finish()
        }
    }

    /** Ends the command that is running, so git stops the rebase there. */
    async stopCommand(): Promise<void> {
        const repository = this.requireRepository()
        const [gitFolder] = await readGitFolders(repository)
        const folder = await readRebaseFolder(gitFolder)
        if (folder !== null) await stopCommand(repository, folder, doneFileOf(gitFolder))
    }

    /** Ends the running command, typed or of a rebase, and any git starts after it, and waits for git to stop. */
    async endCommandRun(): Promise<void> {
        await this.typedCommands.end()
        const run = this.commandRun
        if (run === null) return
        // A command git is about to start needs a stop of its own.
        const retry = setInterval(() => void this.stopCommand().catch(() => undefined), 500)
        try {
            await this.stopCommand()
            await run.finished
        } finally {
            clearInterval(retry)
        }
    }

    /** What the running or last command of a stopped rebase printed, or null when there is none. */
    async readCommandOutput(): Promise<CommandOutput | null> {
        const [gitFolder] = await readGitFolders(this.requireRepository())
        const folder = await readRebaseFolder(gitFolder)
        return folder === null ? null : readLastCommand(gitFolder, folder)
    }

    /** The commands run in this repository during a rebase, newest first. */
    readRecentCommands(): string[] {
        return this.store.get('recentCommands')[this.repositoryPath ?? ''] ?? []
    }

    private rememberCommands(commands: (string | null)[]): void {
        const path = this.repositoryPath
        const added = commands.filter((command) => command !== null)
        if (path === null || added.length === 0) return
        const recent = [...new Set([...added, ...this.readRecentCommands()])].slice(0, MAX_RECENT_COMMANDS)
        this.store.set('recentCommands', { ...this.store.get('recentCommands'), [path]: recent })
    }

    async readBranches(): Promise<Branch[]> {
        return readBranches(this.requireRepository())
    }

    async readRemoteBranches(): Promise<RemoteBranch[]> {
        return readRemoteBranches(this.requireRepository())
    }

    async readNamedCommit(place: RebasePlace): Promise<NamedCommit | null> {
        return readNamedCommit(this.requireRepository(), place)
    }

    async readBranchBase(branchName: string): Promise<CommitRef | null> {
        let base = this.branchBases.get(branchName)
        if (base === undefined) {
            base = readBranchBase(this.requireRepository(), branchName)
            this.branchBases.set(branchName, base)
            base.catch(() => this.branchBases.delete(branchName))
        }
        return base
    }

    saveBranchListCollapsed(isCollapsed: boolean): void {
        const { repositoryPath } = this.requireRepository()
        const otherPaths = this.store.get('collapsedBranchLists').filter((path) => path !== repositoryPath)
        this.store.set('collapsedBranchLists', isCollapsed ? [...otherPaths, repositoryPath] : otherPaths)
    }

    saveTagListCollapsed(isCollapsed: boolean): void {
        const { repositoryPath } = this.requireRepository()
        const otherPaths = this.store.get('collapsedTagLists').filter((path) => path !== repositoryPath)
        this.store.set('collapsedTagLists', isCollapsed ? [...otherPaths, repositoryPath] : otherPaths)
    }

    saveLogScope(scope: LogScope): void {
        const { repositoryPath } = this.requireRepository()
        const logScopes = { ...this.store.get('logScopes') }
        if (scope === 'all-branches') delete logScopes[repositoryPath]
        else logScopes[repositoryPath] = scope
        this.store.set('logScopes', logScopes)
    }

    saveStashListCollapsed(isCollapsed: boolean): void {
        const { repositoryPath } = this.requireRepository()
        const otherPaths = this.store.get('collapsedStashLists').filter((path) => path !== repositoryPath)
        this.store.set('collapsedStashLists', isCollapsed ? [...otherPaths, repositoryPath] : otherPaths)
    }

    saveRemoteListCollapsed(isCollapsed: boolean): void {
        const { repositoryPath } = this.requireRepository()
        const otherPaths = this.store.get('collapsedRemoteLists').filter((path) => path !== repositoryPath)
        this.store.set('collapsedRemoteLists', isCollapsed ? [...otherPaths, repositoryPath] : otherPaths)
    }

    async readRemotes(): Promise<Remote[]> {
        return readRemotes(this.requireRepository())
    }

    async isValidRemoteName(remoteName: string): Promise<boolean> {
        return isValidRemoteName(this.requireRepository(), remoteName)
    }

    /** Fetches from one remote, and reads which tags it has when tags are pushed to it. */
    async fetchRemote(remoteName: string): Promise<CommandRecord> {
        const commands = this.remoteCommands()
        const record = await commands.run(this.requireRepository(), fetchRemoteAction(remoteName))
        return remoteName === tagRemoteOf(await this.readStatus())
            ? this.readRemoteTagsAfter(record, commands)
            : record
    }

    async addRemote(remoteName: string, url: string): Promise<CommandRecord> {
        return runAction(this.requireRepository(), addRemoteAction(remoteName, url))
    }

    /** Renames the remote and then changes its URL, skipping what stays the same, and stops after a failure. */
    async editRemote(remoteName: string, newName: string, newUrl: string): Promise<CommandRecord[]> {
        const repository = this.requireRepository()
        const remote = (await readRemotes(repository)).find((candidate) => candidate.name === remoteName)
        if (remote === undefined) throw new Error(`There is no remote named ${remoteName}`)
        const records: CommandRecord[] = []
        for (const action of editRemoteActions(remote, newName, newUrl)) {
            const record = await runAction(repository, action)
            records.push(record)
            if (record.exitCode !== 0) break
        }
        return records
    }

    async removeRemote(remoteName: string): Promise<CommandRecord> {
        return runAction(this.requireRepository(), removeRemoteAction(remoteName))
    }

    /** Newest first. */
    async readStashes(): Promise<Stash[]> {
        return readStashes(this.requireRepository())
    }

    // The records of the commands run, in order.
    async pushStash(request: StashRequest): Promise<CommandRecord[]> {
        const repository = this.requireRepository()
        const status = await this.readStatus()
        const plan = planStash(request, status, await readIgnoredNames(repository))
        // The files the stash removes that git doesn't track, which Undo has to save first.
        let removedPaths: string[] = []
        if (request.files !== 'staged') {
            const picked = new Set(request.files)
            const listed = new Set([...status.staged, ...status.unstaged].map((change) => change.path))
            const ignored = request.files.filter((path) => !listed.has(path))
            removedPaths = [
                ...(await this.readUntrackedPaths()).filter((path) => picked.has(path)),
                ...(ignored.length > 0 ? await readIgnoredFilesUnder(repository, ignored) : [])
            ]
        }
        const options = { label: 'stash changes', scope: everythingScope(removedPaths) }
        return this.recorded(options, async (target) => {
            const records = await pushStash(target, plan)
            await keepSplitFilesTracked(target)
            return records
        })
    }

    async readIgnoredPaths(): Promise<string[]> {
        return readIgnoredPaths(this.requireRepository())
    }

    async applyStash(stash: StashReference): Promise<CommandRecord> {
        const repository = await this.requireUnchangedStash(stash)
        const scope = everythingScope(await readStashUntrackedPaths(repository, stash.hash))
        const restages = await this.restagesStashes(repository)
        return this.recorded({ label: 'apply stash', scope }, async () =>
            withRestageHelp(await this.takeFromStash(applyStashAction(stash.index, restages)))
        )
    }

    async popStash(stash: StashReference): Promise<CommandRecord> {
        const repository = await this.requireUnchangedStash(stash)
        const scope = everythingScope(await readStashUntrackedPaths(repository, stash.hash))
        const restages = await this.restagesStashes(repository)
        return this.recorded({ label: 'pop stash', scope }, async () =>
            withRestageHelp(await this.takeFromStash(popStashAction(stash.index, restages)))
        )
    }

    async dropStash(stash: StashReference): Promise<CommandRecord> {
        const repository = await this.requireUnchangedStash(stash)
        return this.recorded({ label: 'drop stash', scope: STASH_LIST_SCOPE }, () =>
            runAction(repository, dropStashAction(stash.index))
        )
    }

    async dropAllStashes(): Promise<CommandRecord> {
        const repository = this.requireRepository()
        return this.recorded({ label: 'drop all stashes', scope: STASH_LIST_SCOPE }, () =>
            runAction(repository, dropAllStashesAction())
        )
    }

    async restoreFromStash(stash: StashReference, change: FileChange): Promise<CommandRecord> {
        const repository = await this.requireUnchangedStash(stash)
        const options = { label: `restore ${change.path} from stash`, scope: filesScope([change.path]) }
        return this.recorded(options, () =>
            runAction(repository, restoreFromStashAction(stash.index, change))
        )
    }

    async readStashFiles(stashHash: string): Promise<StashFiles> {
        return readStashFiles(this.requireRepository(), stashHash)
    }

    async branchFromStash(stash: StashReference, branchName: string): Promise<CommandRecord> {
        const repository = await this.requireUnchangedStash(stash)
        const scope = everythingScope(await readStashUntrackedPaths(repository, stash.hash))
        return this.recorded({ label: `create branch ${branchName} from stash`, scope }, () =>
            this.takeFromStash(branchFromStashAction(branchName, stash.index))
        )
    }

    // Applies, pops or branches from a stash, also while files have only their name in the index.
    private async takeFromStash(action: GitAction): Promise<CommandRecord> {
        const repository = this.requireRepository()
        const record = await withoutNamesInIndex(repository, () => runAction(repository, action))
        await keepSplitFilesTracked(repository)
        return record
    }

    async isValidBranchName(branchName: string): Promise<boolean> {
        return isValidBranchName(this.requireRepository(), branchName)
    }

    async readTags(): Promise<TagList> {
        const tags = await readTags(this.requireRepository())
        return {
            tags,
            remoteTags: this.remoteTags && {
                remote: this.remoteTags.remote,
                names: [...this.remoteTags.names]
            }
        }
    }

    async isValidTagName(tagName: string): Promise<boolean> {
        return isValidTagName(this.requireRepository(), tagName)
    }

    async createTag(request: TagRequest): Promise<CommandRecord> {
        const repository = this.requireRepository()
        if (!(await isValidTagName(repository, request.name)))
            throw new Error(`${request.name} isn't a valid tag name`)
        return this.recorded({ label: `create tag ${request.name}`, scope: TAG_SCOPE }, () =>
            runAction(repository, createTagAction(request))
        )
    }

    async pushTag(tagName: string): Promise<CommandRecord> {
        const commands = this.remoteCommands()
        const record = await commands.run(
            this.requireRepository(),
            pushTagAction(await this.requireTagRemote(), tagName)
        )
        await this.readRemoteTags(commands)
        return record
    }

    /**
     * Deletes the tag on the tag remote first when `alsoFromRemote`, and keeps it here if that fails. Undo can take
     * back the deletion only when `alsoFromRemote` is false.
     */
    async deleteTag(tagName: string, alsoFromRemote: boolean): Promise<CommandRecord[]> {
        const repository = this.requireRepository()
        if (!alsoFromRemote) {
            return this.recorded({ label: `delete tag ${tagName}`, scope: TAG_SCOPE }, async () => [
                await runAction(repository, deleteTagAction(tagName))
            ])
        }
        const records: CommandRecord[] = []
        if (alsoFromRemote) {
            const commands = this.remoteCommands()
            const remoteRecord = await commands.run(
                repository,
                deleteRemoteTagAction(await this.requireTagRemote(), tagName)
            )
            records.push(remoteRecord)
            await this.readRemoteTags(commands)
            if (remoteRecord.exitCode !== 0) return records
        }
        records.push(await runAction(repository, deleteTagAction(tagName)))
        return records
    }

    saveCollapsedBranchGroups(groups: string[]): void {
        const { repositoryPath } = this.requireRepository()
        const collapsedBranchGroups = { ...this.store.get('collapsedBranchGroups') }
        if (groups.length === 0) delete collapsedBranchGroups[repositoryPath]
        else collapsedBranchGroups[repositoryPath] = groups
        this.store.set('collapsedBranchGroups', collapsedBranchGroups)
    }

    saveCommitDraft(repositoryPath: string, message: CommitMessage): void {
        if (!this.store.get('recentRepositories').includes(repositoryPath)) {
            throw new Error(`${repositoryPath} isn't a repository opened in GitLantern`)
        }
        const commitDrafts = { ...this.store.get('commitDrafts') }
        if (message.summary.trim() === '' && message.description.trim() === '')
            delete commitDrafts[repositoryPath]
        else commitDrafts[repositoryPath] = message
        this.store.set('commitDrafts', commitDrafts)
    }

    async readDiff(
        change: FileChange,
        staged: boolean,
        showLarge: boolean,
        ignoreWhitespace: boolean
    ): Promise<FileDiff> {
        return readFileDiff(this.requireRepository(), change, staged, showLarge, ignoreWhitespace)
    }

    async readCommitLog(
        scope: LogScope,
        search: string,
        skip: number,
        minimumCount: number
    ): Promise<CommitLogPage> {
        return readCommitLog(this.requireRepository(), scope, search, skip, minimumCount)
    }

    async readRevisionCommit(revision: string): Promise<Commit | null> {
        return readRevisionCommit(this.requireRepository(), revision)
    }

    async readCommitFiles(commitHash: string): Promise<FileChange[]> {
        return readCommitFiles(this.requireRepository(), commitHash)
    }

    async readFileLog(path: string, fromCommit: string | null): Promise<FileLog> {
        return readFileLog(this.requireRepository(), path, fromCommit)
    }

    async readReflog(source: ReflogSource, limit: number | null): Promise<Reflog> {
        return readReflogMoves(this.requireRepository(), source, limit)
    }

    async deleteReflogEntries(source: ReflogSource, entries: ReflogEntryReference[]): Promise<CommandRecord> {
        return deleteReflogEntries(this.requireRepository(), source, entries)
    }

    async readOldStashes(): Promise<OldStashes> {
        return readOldStashes(this.requireRepository())
    }

    async restoreOldStash(commitHash: string): Promise<CommandRecord> {
        const repository = this.requireRepository()
        // git stash store takes any merge commit, so only a commit from the list is passed on.
        const stash = (await readOldStashes(repository)).stashes.find((commit) => commit.hash === commitHash)
        if (stash === undefined) throw new Error('The stashes changed since the list was read. Try again.')
        return this.recorded({ label: 'put back stash', scope: STASH_LIST_SCOPE }, () =>
            runAction(repository, storeStashAction(commitHash, stash.subject))
        )
    }

    async readFileBlame(path: string, commitHash: string | null, fromParent: boolean): Promise<FileBlame> {
        return readFileBlame(this.requireRepository(), path, commitHash, fromParent)
    }

    async readCommitDiff(
        commitHash: string,
        change: FileChange,
        showLarge: boolean,
        ignoreWhitespace: boolean
    ): Promise<FileDiff> {
        return readCommitFileDiff(this.requireRepository(), commitHash, change, showLarge, ignoreWhitespace)
    }

    async readComparisonSummary(comparison: BranchComparison): Promise<ComparisonSummary | null> {
        return readComparisonSummary(this.requireRepository(), comparison)
    }

    async readComparedCommits(
        comparison: BranchComparison,
        commits: ComparedCommits,
        skip: number,
        minimumCount: number
    ): Promise<CommitLogPage> {
        return readComparedCommits(this.requireRepository(), comparison, commits, skip, minimumCount)
    }

    async readComparedFileDiff(
        comparison: BranchComparison,
        change: FileChange,
        showLarge: boolean,
        ignoreWhitespace: boolean
    ): Promise<FileDiff> {
        return readComparedFileDiff(this.requireRepository(), comparison, change, showLarge, ignoreWhitespace)
    }

    async readFileSource(source: FileSource): Promise<string> {
        const contents = await readFileSource(this.requireRepository(), source)
        if (contents === null) throw new Error("Couldn't read the file to show more lines.")
        return contents.toString()
    }

    async stageFiles(paths: string[], allowConflictMarkers: boolean): Promise<StageResult> {
        const markerPaths = allowConflictMarkers ? [] : await this.findConflictMarkers(paths)
        if (markerPaths.length > 0) return { kind: 'has-conflict-markers', paths: markerPaths }
        const record = await this.recorded(
            { label: `stage ${pathsText(paths)}`, scope: STAGING_SCOPE },
            (repository) => runAction(repository, stageFilesAction(paths))
        )
        return { kind: 'staged', record }
    }

    async stageAll(allowConflictMarkers: boolean): Promise<StageResult> {
        const markerPaths = allowConflictMarkers ? [] : await this.findConflictMarkers(null)
        if (markerPaths.length > 0) return { kind: 'has-conflict-markers', paths: markerPaths }
        const record = await this.recorded(
            { label: 'stage all changes', scope: STAGING_SCOPE },
            (repository) => runAction(repository, stageAllAction())
        )
        return { kind: 'staged', record }
    }

    // Only conflicted files are checked, so marker-like lines in other files, such as a Markdown underline, pass.
    private async findConflictMarkers(paths: string[] | null): Promise<string[]> {
        const conflictedPaths = (await this.readStatus()).unstaged
            .filter((change) => change.status === 'U' && (paths === null || paths.includes(change.path)))
            .map((change) => change.path)
        return findPathsWithConflictMarkers(this.requireRepository(), conflictedPaths)
    }

    async writeConflictFile(path: string, text: string): Promise<void> {
        return writeConflictFile(this.requireRepository(), path, text)
    }

    async checkoutConflictSide(paths: string[], side: ConflictSide): Promise<CommandRecord> {
        return runAction(this.requireRepository(), checkoutSideAction(side, paths))
    }

    async removeFiles(paths: string[]): Promise<CommandRecord> {
        return runAction(this.requireRepository(), removeFilesAction(paths))
    }

    private async requireOperation(): Promise<Operation> {
        const { operation } = await this.readStatus()
        if (operation === null) throw new Error('No merge, rebase, cherry-pick or revert is stopped')
        if (operation.running) throw new Error(COMMAND_IS_RUNNING)
        return operation
    }

    async continueOperation(summary: string, description: string): Promise<ContinueResult> {
        const repository = this.requireRepository()
        const operation = await this.requireOperation()
        const { kind } = operation
        // At a pause there is no commit waiting for a message.
        if (operation.pause === undefined) {
            const [gitFolder] = await readGitFolders(repository)
            const message = commitMessageText(summary, description)
            await writeFile(join(gitFolder, messageFileOf(kind)), message)
            if (kind === 'rebase') {
                await saveWaitingMessage(gitFolder, message)
                // At a stop reached from a terminal, the merge's hand changes still have the files that conflict.
                await renewStoppedHandChanges(repository)
            }
        }
        return this.resumeOperation(operation, 'continue')
    }

    async amendAndContinue(request: CommitRequest): Promise<AmendAndContinueResult> {
        const operation = await this.requireOperation()
        if (operation.pause === undefined) throw new Error('No rebase is paused')
        if (!request.amend || request.fixup !== undefined) throw new Error('Expected an amend')

        const { staged } = await this.readStatus()
        let amendRecord: CommandRecord | null = null
        if (isAmendNeeded(request, staged.length)) {
            // git won't amend an empty commit without --allow-empty, which can't empty one when nothing is staged.
            const options =
                staged.length > 0 || hasCommitOption(request.options, '--allow-empty')
                    ? request.options
                    : [...request.options, { name: '--allow-empty' }]
            amendRecord = await this.commit({ ...request, options })
            if (amendRecord.exitCode !== 0) {
                return {
                    record: amendRecord,
                    hasNewConflicts: false,
                    hasStashConflict: false,
                    isAmended: false,
                    amendRecord: null
                }
            }
        }
        const { pause } = operation
        // A command that didn't succeed runs again on the amended commit.
        const result =
            pause.why === 'command' && (pause.outcome === 'failed' || pause.outcome === 'stopped')
                ? await this.runAgain(operation, pause.command)
                : await this.resumeOperation(operation, 'continue')
        return { ...result, isAmended: true, amendRecord }
    }

    /** Runs the command that stopped the rebase again, as it was or changed, and carries on. */
    async runCommandAgain(command: string): Promise<ContinueResult> {
        const operation = await this.requireOperation()
        if (operation.pause?.why !== 'command') throw new Error('No command has stopped the rebase')
        this.rememberCommands([command])
        return this.runAgain(operation, command)
    }

    private async runAgain(operation: Operation, command: string): Promise<ContinueResult> {
        const repository = this.requireRepository()
        const [gitFolder] = await readGitFolders(repository)
        await queueCommand(repository, gitFolder, command)
        return this.resumeOperation(operation, 'continue')
    }

    async skipOperation(): Promise<ContinueResult> {
        const operation = await this.requireOperation()
        if (!operation.canSkip) throw new Error('There is no commit to skip')
        if (operation.kind !== 'rebase') return this.resumeOperation(operation, 'skip')
        const repository = this.requireRepository()
        // Skipping a merge leaves its hand changes out too, or git would fold them into the commit before.
        const putBack = await takeOutStoppedHandChanges(repository)
        try {
            const block = await readSkipBlock(repository)
            if (block !== null) throw new Error(block)
            await keepQueuedSquash(repository, null, 'skipped')
            return await this.resumeOperation(operation, 'skip')
        } finally {
            // Does nothing once git has left the merge.
            await putBack?.()
        }
    }

    private async resumeOperation(operation: Operation, how: 'continue' | 'skip'): Promise<ContinueResult> {
        const repository = this.requireRepository()
        // An `exec` line in the rebase's list can take any length of time.
        const hasCommandsLeft = operation.kind === 'rebase' && (await hasExecLeft(repository))
        const options = hasCommandsLeft ? { timeoutMilliseconds: 0 } : {}
        const [gitFolder] = await readGitFolders(repository)
        // GitLantern's own list needs its messages and settings on every step.
        const folder = await readRebaseFolder(gitFolder)
        const action = how === 'skip' ? skipOperationAction() : continueOperationAction(operation.kind)
        const resume = (): Promise<CommandRecord> => {
            if (folder !== null) {
                const environment = {
                    GIT_EDITOR: MESSAGE_EDITOR,
                    ...commandEnvironment(folder, doneFileOf(gitFolder))
                }
                return runAction(
                    repository,
                    {
                        ...action,
                        gitArguments: [...MESSAGE_SETTINGS, ...action.gitArguments],
                        environment: undefined,
                        differsFromTyped: true
                    },
                    { ...options, environment }
                )
            }
            if (how === 'skip') return runAction(repository, action, options)
            return continueKeepingComments(repository, operation.kind, action, options)
        }
        const resumeWithCommands = (): Promise<CommandRecord> =>
            folder !== null && hasCommandsLeft ? whileGroupingCommands(folder, resume) : resume()
        const run = async (): Promise<CommandRecord> => {
            // At a pause, git would drop the new message it failed to commit.
            const unapplied =
                operation.pause === undefined ? null : await findUnappliedMessage(repository, gitFolder)
            if (unapplied === null) return resumeWithCommands()
            const amended = await runAction(repository, {
                typedArguments: ['commit', '--amend'],
                gitArguments: [...MESSAGE_SETTINGS, 'commit', '--amend', '--allow-empty', '-F', unapplied],
                differsFromTyped: true
            })
            return amended.exitCode === 0 ? resumeWithCommands() : amended
        }
        const staged = await this.stagedInRebase(operation)
        const doneBefore = await readGitFile(gitFolder, join('rebase-merge', 'done'))
        const step = async (): Promise<{ record: CommandRecord; hasStashConflict: boolean }> => {
            if (operation.kind !== 'rebase') return { record: await run(), hasStashConflict: false }
            return runRebaseStep(repository, run, staged)
        }
        const { record, hasStashConflict } = await this.undoHistory.recordContinuation(
            repository,
            this.isStopped,
            hasCommandsLeft ? () => this.whileRunningCommands(repository, step) : step
        )
        // Read before the files of a finished rebase are removed.
        const command = hasCommandsLeft && folder !== null ? await readLastCommand(gitFolder, folder) : null
        if (command !== null) this.changeListener?.onCommandsEnd?.(command)
        const done = await readTodo(gitFolder, 'done')
        const isAtCommand =
            done.at(-1)?.command === 'exec' &&
            doneBefore !== (await readGitFile(gitFolder, join('rebase-merge', 'done')))
        await removeRebaseFiles(gitFolder)
        // A command that fails without moving on leaves the old conflicts, not new ones.
        const after = record.exitCode === 0 ? null : await this.readStatus()
        const hasNewConflicts =
            after !== null &&
            // A merge can stop on its own conflicts and then on the edits from the old merge commit.
            (after.operation?.stoppedAt?.shortHash !== operation.stoppedAt?.shortHash ||
                after.operation?.isAtMergeEdits !== operation.isAtMergeEdits) &&
            after.unstaged.some((change) => change.status === 'U')
        return {
            record: { ...record, output: withShownCommands(record.output) },
            hasNewConflicts,
            hasStashConflict,
            command,
            isAtCommand
        }
    }

    // What git's autostash unstages in a rebase of GitLantern's list, or in one onto the branch's own history. Other
    // rebases are left as git leaves them.
    private async stagedInRebase(operation: Operation): Promise<StagedChanges | null> {
        const repository = this.requireRepository()
        const [gitFolder] = await readGitFolders(repository)
        const folder = await readRebaseFolder(gitFolder)
        const isFromList = folder !== null && !existsSync(join(folder, ADOPTED_FILE))
        const isRestaged = operation.inPlace !== undefined || isFromList
        return isRestaged ? readAutostashedChanges(repository) : null
    }

    async abortOperation(): Promise<CommandRecord> {
        const operation = await this.requireOperation()
        const repository = this.requireRepository()
        const staged = await this.stagedInRebase(operation)
        await this.undoHistory.forgetStopped()
        const run = (): Promise<CommandRecord> => runAction(repository, abortOperationAction(operation.kind))
        if (operation.kind !== 'rebase') return run()
        const { record } = await runRebaseStep(repository, run, staged)
        const [gitFolder] = await readGitFolders(repository)
        await removeRebaseFiles(gitFolder)
        return record
    }

    async bisectStep(step: BisectStep): Promise<CommandRecord> {
        const repository = this.requireRepository()
        const [gitFolder] = await readGitFolders(repository)
        const { goodTerm, badTerm } = await readBisectTerms(gitFolder)
        const words: Record<BisectStep, string> = {
            good: goodTerm,
            bad: badTerm,
            skip: 'skip',
            reset: 'reset'
        }
        return runAction(repository, bisectAction(words[step]))
    }

    async unstageFiles(paths: string[]): Promise<CommandRecord> {
        const { hasCommits } = await this.readStatus()
        return this.recorded(
            { label: `unstage ${pathsText(paths)}`, scope: STAGING_SCOPE },
            async (repository) => {
                const record = await runAction(repository, unstageFilesAction(paths, hasCommits))
                await keepSplitFilesTracked(repository)
                return record
            }
        )
    }

    async unstageAll(): Promise<CommandRecord> {
        const { hasCommits } = await this.readStatus()
        return this.recorded({ label: 'unstage all changes', scope: STAGING_SCOPE }, async (repository) => {
            const record = await runAction(repository, unstageAllAction(hasCommits))
            await keepSplitFilesTracked(repository)
            return record
        })
    }

    async restoreFiles(paths: string[]): Promise<CommandRecord | null> {
        const status = await this.readStatus()
        // Restoring a renamed file brings back the file at the old path.
        const oldPaths = status.unstaged.flatMap(({ path, originalPath }) =>
            originalPath !== undefined && paths.includes(path) ? [originalPath] : []
        )
        return this.recorded(
            { label: `restore ${pathsText(paths)}`, scope: filesScope([...paths, ...oldPaths]) },
            (repository) => restoreFiles(repository, status, paths, this.moveToTrash)
        )
    }

    async applyPatch(request: PatchRequest): Promise<CommandRecord> {
        const { operation, change, pickedLineIndexes } = request
        const part = pickedLineIndexes === null ? 'hunk' : pickedLineIndexes.length === 1 ? 'line' : 'lines'
        const label = `${operation} ${part} in ${change.path}`
        if (operation === 'stash' || operation === 'stash-staged') {
            const stashLabel = `stash ${part} in ${change.path}`
            return this.recorded({ label: stashLabel, scope: everythingScope() }, async (repository) => {
                const record = await stashPatch(repository, request)
                await keepSplitFilesTracked(repository)
                return record
            })
        }
        const scope = operation === 'restore' ? filesScope([change.path]) : STAGING_SCOPE
        return this.recorded({ label, scope }, async (repository) => {
            const record = await applyPatch(repository, { ...request, operation })
            if (operation === 'unstage') await keepSplitFilesTracked(repository)
            return record
        })
    }

    /** The full path of a file in the repository. Throws unless the path is inside the repository. */
    fullPathOf(path: string): string {
        return resolveInsideFolder(this.requireRepository().repositoryPath, path)
    }

    /** The paths in `paths` that are in the working tree now. */
    existingPaths(paths: string[]): string[] {
        return existingPaths(this.requireRepository().repositoryPath, paths)
    }

    /**
     * Writes a read-only copy of a file as it was in a commit, or with `fromParent` just before it, under
     * `copiesFolder`, and returns the copy's full path. Old copies there are deleted first.
     */
    async writeFileVersion(
        commitHash: string,
        path: string,
        fromParent: boolean,
        copiesFolder: string
    ): Promise<string> {
        const repository = this.requireRepository()
        resolveInsideFolder(repository.repositoryPath, path)
        const version = await readFileVersion(repository, commitHash, path, fromParent)
        await removeOldVersionCopies(copiesFolder, Date.now())
        return writeVersionCopy(copiesFolder, path, version.shortHash, version.contents)
    }

    /** Adds a line to the .gitignore in the repository's top folder. */
    async addToGitignore(line: string): Promise<void> {
        await this.recorded(
            { label: `add ${line} to .gitignore`, scope: filesScope(['.gitignore']) },
            (repository) => appendToGitignore(repository.repositoryPath, line)
        )
    }

    // While git is stopped, a commit or reset is part of the stopped operation and gets no Undo step of its own.
    private async recordedHeadMove(options: RecordOptions, action: GitAction): Promise<CommandRecord> {
        const repository = this.requireRepository()
        const run = (): Promise<CommandRecord> => runAction(repository, action)
        return (await this.isStopped())
            ? this.undoHistory.recordContinuation(repository, this.isStopped, run)
            : this.recorded(options, run)
    }

    async commit(request: CommitRequest): Promise<CommandRecord> {
        // A message given here replaces one still waiting at a stopped rebase, even when it is HEAD's old message.
        const unapplied = request.amend && !request.keepMessage ? await this.findWaitingMessage() : null
        const repository = this.requireRepository()
        const oldMessage = await readPausedMessage(repository)
        const record = await this.runCommit(request)
        if (record.exitCode !== 0) return record
        if (unapplied !== null) await rm(unapplied)
        if (oldMessage !== null) await keepQueuedSquash(repository, oldMessage, 'committed')
        return record
    }

    private async findWaitingMessage(): Promise<string | null> {
        const repository = this.requireRepository()
        const [gitFolder] = await readGitFolders(repository)
        return findUnappliedMessage(repository, gitFolder)
    }

    private async runCommit(request: CommitRequest): Promise<CommandRecord> {
        const options: RecordOptions = request.amend
            ? { label: 'amend the last commit', scope: BRANCH_SCOPE }
            : {
                  label: `commit “${request.summary}”`,
                  scope: BRANCH_SCOPE,
                  commitMessage: { summary: request.summary, description: request.description }
              }
        return this.recordedHeadMove(options, commitAction(request))
    }

    async readLastCommit(): Promise<LastCommit> {
        const commit = await readLastCommit(this.requireRepository())
        // The form shows what Continue will commit.
        const unapplied = await this.findWaitingMessage()
        return unapplied === null
            ? commit
            : { ...commit, ...splitCommitMessage(await readFile(unapplied, 'utf8')) }
    }

    async readCommitTemplate(): Promise<CommitMessage | null> {
        return readCommitTemplate(this.requireRepository())
    }

    async readDate(text: string): Promise<number | null> {
        return readGitDate(this.requireRepository(), text)
    }

    /** `isAskedByUser` is false for an automatic fetch, which never asks the user anything. */
    async fetch(isAskedByUser = true): Promise<CommandRecord> {
        const commands = isAskedByUser ? this.remoteCommands() : NOT_ASKING
        return this.readRemoteTagsAfter(await commands.run(this.requireRepository(), fetchAction()), commands)
    }

    // See pullActionOf for where the pull comes from.
    async pull(mode: PullMode | null, remote?: string): Promise<PullResult> {
        return this.pullWith(this.remoteCommands(), mode, remote)
    }

    private async pullWith(
        commands: RemoteCommands,
        mode: PullMode | null,
        remote?: string
    ): Promise<PullResult> {
        const status = await this.readStatus()
        const action = pullActionOf(status, mode, remote)
        return this.recorded(
            { label: 'pull', scope: everythingScope(), isStopped: this.isStopped },
            (repository) => runPull(repository, action, pulledBranchOf(status, remote), commands.run)
        )
    }

    async readMergePreview(branchName: string): Promise<MergePreview> {
        return readMergePreview(this.requireRepository(), branchName)
    }

    async joinBranch(request: BranchJoinRequest): Promise<BranchJoinResult> {
        return this.recorded(await this.joinRecordOptions(request, []), () => this.runBranchJoin(request))
    }

    private async joinRecordOptions(
        request: BranchJoinRequest,
        untrackedPaths: string[]
    ): Promise<RecordOptions> {
        const currentBranch = (await this.readStatus()).branchName ?? 'HEAD'
        const label =
            request.join === 'rebase'
                ? `rebase ${currentBranch} onto ${request.branchName}`
                : `${request.join} ${request.branchName} into ${currentBranch}`
        return { label, scope: everythingScope(untrackedPaths), isStopped: this.isStopped }
    }

    private async runBranchJoin(request: BranchJoinRequest): Promise<BranchJoinResult> {
        const repository = this.requireRepository()
        const record = await runAction(repository, branchJoinAction(request))
        const result = {
            record,
            isStopped: false,
            hasConflicts: false,
            isBlockedByChanges: false,
            overwrittenPaths: []
        }
        if (record.exitCode === 0) {
            return request.join === 'squash'
                ? {
                      ...result,
                      squashMessage: await readSquashMessage(
                          repository,
                          request.branchName,
                          this.settings.get('squashMessage')
                      )
                  }
                : result
        }
        const stop = await readStop(repository)
        if (stop.isStopped) return { ...result, ...stop }
        // Git's messages can be in any language, so any changed files are taken as the reason.
        const status = await this.readStatus()
        return {
            ...result,
            isBlockedByChanges: status.staged.length + status.unstaged.length > 0,
            overwrittenPaths: overwrittenPaths(record.output)
        }
    }

    async stashAndJoinBranch(
        request: BranchJoinRequest,
        overwrittenPaths: string[]
    ): Promise<{ records: CommandRecord[]; result: BranchJoinResult | null }> {
        const repository = this.requireRepository()
        const status = await this.readStatus()
        // `git rebase --continue` refuses while a file has only its name in the index.
        let isRebaseStopped = false
        const stashAndJoin = async (): Promise<{
            records: CommandRecord[]
            result: BranchJoinResult | null
        }> => {
            const stashTipBefore = await readStashTip(repository)
            const records = [
                await runAction(repository, stashBeforeJoinAction(status, overwrittenPaths, request.join))
            ]
            if (records[0].exitCode !== 0) return { records, result: null }
            // With nothing to save, git makes no stash, and popping would apply an older one.
            const madeStash = (await readStashTip(repository)) !== stashTipBefore
            const result = await this.runBranchJoin(request)
            isRebaseStopped = request.join === 'rebase' && result.isStopped
            records.push(result.record)
            if (result.record.exitCode !== 0 && !result.isStopped && madeStash)
                records.push(await runAction(repository, popStashAction()))
            return { records, result }
        }
        return this.recorded(await this.joinRecordOptions(request, overwrittenPaths), () =>
            withoutNamesInIndex(repository, stashAndJoin, () => isRebaseStopped)
        )
    }

    async abortBranchJoin(join: BranchJoin): Promise<CommandRecord> {
        await this.undoHistory.forgetStopped()
        return runAction(this.requireRepository(), abortBranchJoinAction(join))
    }

    /** Where `push` would send the current branch. What git can't say is null. */
    async describePush(remote?: string): Promise<PushTarget> {
        const { repositoryPath } = this.requireRepository()
        try {
            const status = await this.readStatus()
            return {
                repositoryPath,
                subject: status.branchName,
                remote: remote ?? defaultPushRemoteOf(status)
            }
        } catch {
            return { repositoryPath, subject: null, remote: null }
        }
    }

    /** Where `pushTag` would send the tag. What git can't say is null. */
    async describeTagPush(tagName: string): Promise<PushTarget> {
        const { repositoryPath } = this.requireRepository()
        const remote = await this.requireTagRemote().catch(() => null)
        return { repositoryPath, subject: `tag ${tagName}`, remote }
    }

    /** Pulls, then pushes if the pull worked. Returns the commands that ran. */
    async pullThenPush(mode: PullMode): Promise<CommandRecord[]> {
        const commands = this.remoteCommands()
        const { record: pullRecord } = await this.pullWith(commands, mode)
        if (pullRecord.exitCode !== 0) return [pullRecord]
        return [pullRecord, await this.pushWith(commands)]
    }

    // See pushActionOf for where the push goes.
    async push(remote?: string): Promise<CommandRecord> {
        return this.pushWith(this.remoteCommands(), remote)
    }

    private async pushWith(commands: RemoteCommands, remote?: string): Promise<CommandRecord> {
        const action = pushActionOf(await this.readStatus(), remote)
        return this.readRemoteTagsAfter(await commands.run(this.requireRepository(), action), commands)
    }

    /** Makes a plain push of `branchName` go to `remote`. Returns null when its own setting already names it. */
    async setBranchPushRemote(branchName: string, remote: string): Promise<CommandRecord | null> {
        return this.recorded(
            { label: `change where ${branchName} pushes`, scope: REMOTE_SETTINGS_SCOPE },
            async (repository) => {
                const settings = await readPushRemoteSettings(repository, branchName)
                const action = branchPushRemoteActionOf(branchName, settings, remote)
                return action && runAction(repository, action)
            }
        )
    }

    /** Makes `branchName` pull from `upstream`, such as origin/main. */
    async setBranchUpstream(branchName: string, upstream: string): Promise<CommandRecord> {
        return this.recorded(
            { label: `change where ${branchName} pulls from`, scope: REMOTE_SETTINGS_SCOPE },
            (repository) => runAction(repository, setUpstreamAction(branchName, upstream))
        )
    }

    async switchBranch(target: SwitchTarget): Promise<SwitchResult> {
        const record = await this.recorded(
            { label: `switch to ${switchTargetLabel(target)}`, scope: everythingScope() },
            (repository) => runAction(repository, switchAction(target))
        )
        if (record.exitCode === 0) return { record, overwrittenPaths: [], otherWorktree: null }
        const otherWorktree =
            target.isRemote || target.isCommit
                ? null
                : await readWorktreeOf(this.requireRepository(), target.name)
        return { record, overwrittenPaths: overwrittenPaths(record.output), otherWorktree }
    }

    async stashAndSwitch(target: SwitchTarget, overwrittenPaths: string[]): Promise<CommandRecord[]> {
        const repository = this.requireRepository()
        const status = await this.readStatus()
        const options = {
            label: `switch to ${switchTargetLabel(target)}`,
            scope: everythingScope(overwrittenPaths)
        }
        const stashAndSwitch = async (): Promise<CommandRecord[]> => {
            const stashTipBefore = await readStashTip(repository)
            const records = [await runAction(repository, stashBeforeSwitchAction(status, overwrittenPaths))]
            if (records[0].exitCode !== 0) return records
            // With nothing to save, git makes no stash, and popping would apply an older one.
            const madeStash = (await readStashTip(repository)) !== stashTipBefore
            const switchRecord = await runAction(repository, switchAction(target))
            records.push(switchRecord)
            if (switchRecord.exitCode !== 0 && madeStash)
                records.push(await runAction(repository, popStashAction()))
            return records
        }
        return this.recorded(options, () => withoutNamesInIndex(repository, stashAndSwitch))
    }

    async createBranch(branchName: string): Promise<CommandRecord> {
        return this.recorded({ label: `create branch ${branchName}`, scope: BRANCH_SCOPE }, (repository) =>
            runAction(repository, createBranchAction(branchName))
        )
    }

    async createBranchFrom(branchName: string, startBranchName: string): Promise<CommandRecord> {
        const repository = this.requireRepository()
        if (!(await isValidBranchName(repository, branchName)))
            throw new Error(`${branchName} isn't a valid branch name`)
        return this.recorded({ label: `create branch ${branchName}`, scope: BRANCH_SCOPE }, () =>
            runAction(repository, createBranchFromAction(branchName, startBranchName))
        )
    }

    async readRemoteBranchOf(branchName: string): Promise<string | null> {
        const upstream = await readUpstream(this.requireRepository(), branchName)
        return upstream?.remote ? upstream.shortName : null
    }

    async renameBranch(branchName: string, newName: string): Promise<CommandRecord> {
        const repository = this.requireRepository()
        if (!(await isValidBranchName(repository, newName)))
            throw new Error(`${newName} isn't a valid branch name`)
        return this.recorded({ label: `rename ${branchName} to ${newName}`, scope: BRANCH_SCOPE }, () =>
            runAction(repository, renameBranchAction(branchName, newName))
        )
    }

    async readBranchDeletion(branchName: string): Promise<BranchDeletion> {
        const { branchName: headName } = await this.readStatus()
        return readBranchDeletion(this.requireRepository(), branchName, headName ?? 'HEAD')
    }

    // The remote branch goes first, so that git branch -d checks against HEAD instead of an upstream that's going away
    // too. Undo can take back the deletion only when `alsoDeleteRemoteBranch` is false.
    async deleteBranch(
        branchName: string,
        force: boolean,
        alsoDeleteRemoteBranch: boolean
    ): Promise<CommandRecord[]> {
        const repository = this.requireRepository()
        if (!alsoDeleteRemoteBranch) {
            return this.recorded({ label: `delete branch ${branchName}`, scope: BRANCH_SCOPE }, async () => [
                await runAction(repository, deleteBranchAction(branchName, force))
            ])
        }
        const records: CommandRecord[] = []
        if (alsoDeleteRemoteBranch) {
            const remoteBranch = (await readUpstream(repository, branchName))?.remote
            if (!remoteBranch) throw new Error(`${branchName} doesn't follow a remote branch`)
            // git branch -d and -D refuse a branch another worktree has checked out.
            const worktree = await readWorktreeOf(repository, branchName)
            if (worktree !== null) throw new Error(`${branchName} is checked out in ${worktree}`)
            const remoteRecord = await this.remoteCommands().run(
                repository,
                deleteRemoteBranchAction(remoteBranch.name, remoteBranch.branchName)
            )
            records.push(remoteRecord)
            if (remoteRecord.exitCode !== 0) return records
        }
        records.push(await runAction(repository, deleteBranchAction(branchName, force)))
        return records
    }

    async createBranchAt(request: BranchAtRequest): Promise<CommandRecord> {
        const repository = this.requireRepository()
        if (!(await isValidBranchName(repository, request.name)))
            throw new Error(`${request.name} isn't a valid branch name`)
        // Switching to the new branch can change files, while only creating it changes no file.
        const scope = request.switchToBranch ? everythingScope() : BRANCH_SCOPE
        return this.recorded({ label: `create branch ${request.name}`, scope }, () =>
            runAction(repository, createBranchAtAction(request))
        )
    }

    async replayCommit(replay: CommitReplay, commitHash: string): Promise<CommitReplayResult> {
        const repository = this.requireRepository()
        const options = {
            label: `${replay} ${shortHashOf(commitHash)}`,
            scope: everythingScope(),
            isStopped: this.isStopped
        }
        const record = await this.recorded(options, () =>
            runAction(repository, commitReplayAction(replay, commitHash))
        )
        if (record.exitCode === 0) return { record, isStopped: false, hasConflicts: false }
        return { record, ...(await readStop(repository)) }
    }

    async readRewriteBlock(kind: RewriteKind, commitHash: string): Promise<RewriteBlock | null> {
        return readRewriteBlock(this.requireRepository(), kind, commitHash)
    }

    async readRewriteDetails(commitHash: string): Promise<RewriteDetails> {
        return readRewriteDetails(this.requireRepository(), commitHash)
    }

    async rewordCommit(request: RewriteRequest): Promise<RewriteResult> {
        const label = `reword ${shortHashOf(request.commitHash)}`
        return this.recorded({ label, scope: BRANCH_SCOPE }, (repository) =>
            rewordCommit(repository, request)
        )
    }

    async readSquashDetails(commitHash: string): Promise<SquashDetails> {
        return readSquashDetails(this.requireRepository(), commitHash)
    }

    async squashCommit(request: RewriteRequest): Promise<RewriteResult> {
        const [previousHash = ''] = await readParentHashes(this.requireRepository(), request.commitHash)
        const label = `squash ${shortHashOf(request.commitHash)} into ${shortHashOf(previousHash)}`
        return this.recorded({ label, scope: BRANCH_SCOPE }, (repository) =>
            squashCommit(repository, request)
        )
    }

    async readDropDetails(commitHash: string): Promise<RewriteDetails> {
        return readRewriteDetails(this.requireRepository(), commitHash, true)
    }

    async readDropPreview(commitHash: string): Promise<DropPreview> {
        return readDropPreview(this.requireRepository(), commitHash)
    }

    async readRebaseList(from: RebaseListFrom): Promise<RebaseList> {
        return readRebaseList(this.requireRepository(), from)
    }

    async readRebasePreview(request: RebaseRequest): Promise<RebasePreview> {
        return readRebasePreview(this.requireRepository(), request)
    }

    async runRebaseList(request: RebaseRequest): Promise<RebaseResult> {
        const options = { label: 'interactive rebase', scope: everythingScope(), isStopped: this.isStopped }
        const { commands } = request
        return this.recorded(options, (repository) => {
            if (commands === undefined || !hasCommands(commands)) return runRebaseList(repository, request)
            this.rememberCommands([
                ...commands.placed.map(({ command }) => command),
                commands.afterEveryCommit
            ])
            return this.whileRunningCommands(repository, async () => {
                const result = await runRebaseList(repository, request)
                if (result.command) this.changeListener?.onCommandsEnd?.(result.command)
                return result
            })
        })
    }

    async readRemainingCommits(): Promise<RemainingCommits> {
        return readRemainingCommits(this.requireRepository())
    }

    async saveRemainingCommits(request: RemainingCommitsRequest): Promise<CommandRecord> {
        const repository = this.requireRepository()
        return this.undoHistory.recordContinuation(repository, this.isStopped, () =>
            saveRemainingCommits(repository, request)
        )
    }

    async dropCommit(request: DropRequest): Promise<DropResult> {
        const label = `drop ${shortHashOf(request.commitHash)}`
        const options = { label, scope: everythingScope(), isStopped: this.isStopped }
        return this.recorded(options, (repository) => dropCommit(repository, request))
    }

    async resetBranch(request: ResetRequest): Promise<CommandRecord> {
        const branchName = (await this.readStatus()).branchName ?? 'HEAD'
        const label = `reset ${branchName} to ${shortHashOf(request.commitHash)}`
        const scope = request.mode === 'soft' ? BRANCH_SCOPE : everythingScope()
        return this.recordedHeadMove({ label, scope }, resetAction(request))
    }

    async softResetLastCommit(): Promise<CommandRecord> {
        return this.recordedHeadMove(
            { label: 'soft reset last commit', scope: BRANCH_SCOPE },
            softResetLastCommitAction()
        )
    }

    async splitCommit(): Promise<CommandRecord> {
        const { operation, staged } = await this.readStatus()
        if (!operation?.pause?.canSplit) throw new Error("This commit can't be split")
        // The reset would drop changes that are only in the index.
        if (staged.length > 0) throw new Error('Unstage the staged files first')
        return this.recordedHeadMove({ label: 'split commit', scope: everythingScope() }, splitCommitAction())
    }

    readUndoState(): Promise<UndoState> {
        return this.undoHistory.readState()
    }

    /** Undoes the newest action, or redoes the newest one undone. Refuses while git is stopped partway. */
    async undo(direction: UndoDirection): Promise<UndoOutcome> {
        const repository = this.requireRepository()
        const step = (await this.undoHistory.readState())[direction]
        const { operation, unstaged } = await this.readStatus()
        const refused = (reason: string, label: string): UndoOutcome => ({
            kind: 'refused',
            label,
            reason,
            historyCleared: false
        })
        if (step !== null && operation !== null) {
            return refused(`finish or abort the ${operation.kind} first`, step.label)
        }
        // Tag and branch checkpoints don't read the index, so they alone wouldn't notice a conflict.
        if (step !== null && unstaged.some((change) => change.status === 'U')) {
            return refused('resolve the conflicts first', step.label)
        }
        return this.undoHistory.run(repository, direction)
    }

    async forcePush(checkIncludes: boolean): Promise<CommandRecord> {
        const repository = this.requireRepository()
        const commands = this.remoteCommands()
        const action = forcePushAction(await readUpstreamTarget(repository), checkIncludes)
        return this.readRemoteTagsAfter(await commands.run(repository, action), commands)
    }

    async readRemoteOnlyCommits(): Promise<RemoteOnlyCommits> {
        return readRemoteOnlyCommits(this.requireRepository())
    }

    async readAuthors(): Promise<string[]> {
        const repository = this.requireRepository()
        return readAuthors(repository, await this.readIdentity(repository))
    }

    async saveIdentity(
        name: string,
        email: string
    ): Promise<{ identity: Identity; records: CommandRecord[] }> {
        const repository = this.requireRepository()
        const records: CommandRecord[] = []
        for (const action of saveIdentityActions(name, email)) {
            records.push(await runAction(repository, action))
        }
        return { identity: await this.readIdentity(repository), records }
    }

    readGitConfig(): Promise<GitConfigSnapshot> {
        return this.gitConfig.read()
    }

    readGitConfigKeys(): Promise<DocumentedConfigKey[]> {
        return this.gitConfig.readKeys()
    }

    /** Config changes are not recorded for Undo. */
    changeGitConfig(change: GitConfigChange): Promise<CommandRecord> {
        return this.gitConfig.change(change)
    }

    saveSystemGitConfig(changes: GitConfigChange[]): Promise<GitConfigSaveResult> {
        return this.gitConfig.saveSystem(changes)
    }

    gitConfigFileToOpen(scope: ConfigFileScope): Promise<string> {
        return this.gitConfig.fileToOpen(scope)
    }

    // After the user changes the repository's own config, the repository stays trusted if it was trusted before the
    // change. Programs that were untrusted before the change don't become trusted.
    private async trustProgramsAfterConfigWrite(): Promise<() => Promise<void>> {
        const repository = this.requireRepository()
        const wasTrusted = isTrusted(
            this.store,
            repository.repositoryPath,
            await findRepositoryPrograms(repository)
        )
        return async () => {
            if (!wasTrusted) return
            rememberTrust(this.store, repository.repositoryPath, await findRepositoryPrograms(repository))
        }
    }

    /** Runs `action` and records what it changed, so Undo can take it back. */
    private recorded<Result>(
        options: RecordOptions,
        action: (repository: GitRepository) => Promise<Result>
    ): Promise<Result> {
        const repository = this.requireRepository()
        return this.undoHistory.record(repository, options, () => action(repository))
    }

    private readonly isStopped = async (): Promise<boolean> => (await this.readStatus()).operation !== null

    private async readUntrackedPaths(): Promise<string[]> {
        return (await this.readStatus()).unstaged
            .filter((change) => change.status === '?')
            .map((change) => change.path)
    }

    // A failed command most likely couldn't reach the remote either, so the tags known before are kept.
    private async readRemoteTagsAfter(
        record: CommandRecord,
        commands: RemoteCommands
    ): Promise<CommandRecord> {
        if (record.exitCode === 0) await this.readRemoteTags(commands)
        return record
    }

    private async readRemoteTags(commands: RemoteCommands): Promise<void> {
        const remote = tagRemoteOf(await this.readStatus())
        try {
            const repository = this.requireRepository()
            this.remoteTags =
                remote === null
                    ? null
                    : {
                          remote,
                          names: await commands.runQuietly(repository, (environment, signal) =>
                              readRemoteTagNames(repository, remote, environment, signal)
                          )
                      }
        } catch {
            this.remoteTags = null
        }
    }

    private async restagesStashes(repository: GitRepository): Promise<boolean> {
        return this.settings.get('restageStashedChanges') || (await readStashIndexSetting(repository))
    }

    // Another program or window adding or dropping a stash shifts the older stashes' indexes, so an index can end up pointing at a different stash.
    private async requireUnchangedStash(stash: StashReference): Promise<GitRepository> {
        const repository = this.requireRepository()
        if ((await readStashHashAt(repository, stash.index)) !== stash.hash) {
            throw new Error('The stashes changed since the list was read. Try again.')
        }
        return repository
    }

    private async requireTagRemote(): Promise<string> {
        const remote = tagRemoteOf(await this.readStatus())
        if (remote === null) throw new Error('This repository has no remote')
        return remote
    }

    private async finishOpening(repositoryPath: string): Promise<OpenResult> {
        this.repositoryPath = repositoryPath
        this.branchBases.clear()
        this.windowLink?.onRepositoryChanged()
        await this.updateWatcher()
        const recentPaths = this.store.get('recentRepositories').filter((path) => path !== repositoryPath)
        this.saveRecent([repositoryPath, ...recentPaths].slice(0, MAX_RECENT_REPOSITORIES), repositoryPath)

        return { kind: 'opened', repository: await this.describeRepository(repositoryPath) }
    }

    private async describeRepository(repositoryPath: string): Promise<OpenedRepository> {
        return {
            path: repositoryPath,
            name: basename(repositoryPath),
            identity: await this.readIdentity(this.requireRepository()),
            collapsedBranchGroups: this.store.get('collapsedBranchGroups')[repositoryPath] ?? [],
            isBranchListCollapsed: this.store.get('collapsedBranchLists').includes(repositoryPath),
            isTagListCollapsed: this.store.get('collapsedTagLists').includes(repositoryPath),
            isStashListCollapsed: this.store.get('collapsedStashLists').includes(repositoryPath),
            isRemoteListCollapsed: this.store.get('collapsedRemoteLists').includes(repositoryPath),
            logScope: this.store.get('logScopes')[repositoryPath] ?? 'all-branches',
            commitDraft: this.store.get('commitDrafts')[repositoryPath] ?? {
                summary: '',
                description: ''
            }
        }
    }

    private async readIdentity(repository: GitRepository): Promise<Identity> {
        const readSetting = async (settingName: string): Promise<string | null> => {
            const result = await runGit({ ...repository, gitArguments: ['config', settingName] })
            return result.exitCode === 0 ? result.stdout.toString().trim() : null
        }
        return { name: await readSetting('user.name'), email: await readSetting('user.email') }
    }

    // Every git command that contacts a remote for one action runs through one of these, which shares the answers.
    private remoteCommands(): RemoteCommands {
        return this.createAsker?.() ?? NOT_ASKING
    }

    private requireGit(): Git {
        if (this.gitInUse.git === null) throw new Error('Git has not been found')
        return this.gitInUse.git
    }

    private requireRepository(): GitRepository {
        if (this.repositoryPath === null) throw new Error('No repository is open')
        return { ...this.requireGit(), repositoryPath: this.repositoryPath }
    }
}
