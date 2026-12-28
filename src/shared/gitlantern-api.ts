import type { CommandQuestion } from './typed-command/command-question'
import type { CommandFlags, CommandName, SuggestionNames } from './typed-command/suggestion-types'
import type { TypedCommandProblem } from './typed-command/read-typed-command'
import type { CommandView } from './typed-command/command-view'
import type { TypedLogQuery } from './typed-command/typed-log'
import type { TypedCommandState } from './typed-command/typed-command-state'
import type { StashRequest } from './stash-plan'
import type { MenuCommand, MenuState } from './app-menus'
import type { BranchComparison, ComparedCommits, ComparisonSummary } from './branch-comparison'
import type { CommandRecord } from './command-record'
import type { GitQuestion, GitQuestionAnswer } from './git-questions'
import type { CommitMessage } from './commit-message'
import type { AboutDetails } from './about-details'
import type { EditorChoices } from './editor-choice'
import type { EditorRecents } from './editor-recents'
import type {
    ConfigFileScope,
    DocumentedConfigKey,
    GitConfigChange,
    GitConfigSaveResult,
    GitConfigSnapshot
} from './git-config'
import type { UndoDirection, UndoOutcome, UndoState } from './undo'
import type { CommitRequest, LastCommit } from './commit-options'
import type {
    BranchAtRequest,
    BranchJoin,
    BranchJoinRequest,
    CommitReplay,
    ConflictSide,
    PatchRequest,
    PullMode,
    FastForwardMode,
    ResetRequest,
    SwitchTarget,
    TagRequest
} from './git-actions'
import type { Commit, CommitLogPage, CommitRef, FileBlame, FileLog, LogScope } from './history-types'
import type { Notification, Severity } from './notifications'
import type { OldStashes, Reflog, ReflogEntryReference, ReflogSource } from './reflog-types'
import type { OpenSourceNotice } from './open-source-notices'
import type {
    Branch,
    FileChange,
    FileDiff,
    FileSource,
    Remote,
    RemoteBranch,
    RemoteOnlyCommits,
    RepositoryStatus,
    Stash,
    StashFiles,
    StashReference,
    TagList
} from './repository-types'
import type { SettingKey, Settings } from './settings'
import type { PushPopupContent } from './push-outcome'
import type { UpdateStatus } from './update-types'
import type {
    DropPreview,
    DropRequest,
    DropResult,
    RewriteDetails,
    RewriteRequest,
    RewriteResult,
    SquashDetails
} from './rewrite-types'
import type { RewriteBlock, RewriteKind } from './rewrite-blocks'
import type {
    ChangedList,
    RebaseList,
    RebaseListFrom,
    RebasePlace,
    RebasePreview,
    RebaseRequest,
    RebaseResult
} from './rebase-list'
import type { CommandOutput } from './rebase-command'
import type { RemainingCommits, RemainingCommitsRequest } from './remaining-commits'

export type GitCheck =
    | { state: 'ok'; version: string; path: string }
    | { state: 'missing' }
    | { state: 'too-old'; version: string }

export interface Identity {
    name: string | null
    email: string | null
}

export interface OpenedRepository {
    path: string
    name: string
    identity: Identity
    collapsedBranchGroups: string[]
    isBranchListCollapsed: boolean
    isTagListCollapsed: boolean
    isStashListCollapsed: boolean
    isRemoteListCollapsed: boolean
    logScope: LogScope
    commitDraft: CommitMessage
}

export type RepositoryProgramSummary =
    { kind: 'setting'; name: string; value: string } | { kind: 'hook'; name: string }

/** What the command box needs to explain and check a line while it is typed. */
export interface TypedCommandContext {
    // Alias names in lower case, without `alias.`, to their values.
    aliases: Record<string, string>
    gitCommandNames: string[]
    isBisecting: boolean
    isColorOff: boolean
    // Commands typed in this repository, newest first.
    recentCommands: string[]
}

export type TypedCommandQuestion = CommandQuestion & { id: string }

export interface TypedCommandOptions {
    // The ids of the questions the user has confirmed for this line.
    confirmedQuestions: string[]
    // The folders the user has trusted for this line, as `untrusted` named them.
    trustedFolders: string[]
}

export type TypedCommandResult =
    | { kind: 'problem'; problem: TypedCommandProblem['problem'] }
    | { kind: 'question'; question: TypedCommandQuestion }
    | { kind: 'untrusted'; folder: string; programs: RepositoryProgramSummary[] }
    | { kind: 'started'; id: string }
    | { kind: 'cancelled' }

export type OpenResult =
    | { kind: 'opened'; repository: OpenedRepository }
    | { kind: 'not-a-repository'; folder: string; message: string }
    | { kind: 'folder-not-found'; folder: string }
    | { kind: 'needs-trust'; path: string; programs: RepositoryProgramSummary[] }
    | { kind: 'failed'; message: string }
    // Another window already shows the repository, so that window was brought forward instead.
    | { kind: 'shown-in-other-window' }

export interface CommitReplayResult {
    record: CommandRecord
    // True when git stopped partway, so abortOperation can undo it.
    isStopped: boolean
    // True when some files are left with conflicts.
    hasConflicts: boolean
}

export interface SwitchResult {
    record: CommandRecord
    // The files git named when it refused to switch because the switch would overwrite them; empty otherwise.
    overwrittenPaths: string[]
    // The folder of another worktree that has the branch checked out, set when the switch failed; null otherwise.
    otherWorktree: string | null
}

/** A pull git refused because both sides have changes. */
export interface DivergedPull {
    /** The branch that was pulled, such as origin/main. */
    remoteBranch: string
    ahead: number
    behind: number
}

export interface PullResult {
    record: CommandRecord
    /** null unless git refused because both sides have changes. */
    diverged: DivergedPull | null
}

export interface MergePreview {
    // The message git would write for the merge commit.
    message: string
    // The current branch already has every commit from the branch being merged.
    isMerged: boolean
    // The current branch has no commits the merged branch lacks, so a merge can just move it forward.
    canFastForward: boolean
    /** What git's merge.ff setting says. */
    fastForward: FastForwardMode
    // The files and folders git expects to conflict; null when git can't tell. A folder's path ends with a slash.
    conflictingPaths: string[] | null
}

export interface DeletionCheck {
    // What git branch -d checks the branch against, such as "main" or "origin/fix".
    mergedInto: string
    isMerged: boolean
    // The commits that only the deleted branches have.
    lostCommitCount: number
}

export interface BranchDeletion {
    // The remote branch the branch follows; null when it follows none.
    remoteBranch: { remote: string; branchName: string } | null
    // Deleting only the local branch.
    localOnly: DeletionCheck
    // Deleting the remote branch too; null when remoteBranch is null.
    withRemoteBranch: DeletionCheck | null
}

export interface BranchJoinResult {
    record: CommandRecord
    // Git stopped partway and left the merge, squash or rebase to finish or abort.
    isStopped: boolean
    hasConflicts: boolean
    // Git refused before starting while files had changes, which a stash may get out of the way.
    isBlockedByChanges: boolean
    // The files git named as in the way; empty when it named none.
    overwrittenPaths: string[]
    // After a squash that worked, the message for the commit that finishes it.
    squashMessage?: { summary: string; description: string }
}

export type CloneResult =
    | { kind: 'cloned'; result: OpenResult; record: CommandRecord }
    | { kind: 'failed'; message: string }
    | { kind: 'cancelled' }

// Continuing can stop again at new conflicts, which git reports as a failure.
export interface ContinueResult {
    record: CommandRecord
    hasNewConflicts: boolean
    // A rebase finished, and the changes git had set aside conflicted on the way back and are in Stashes.
    hasStashConflict: boolean
    // The last command this step ran, or null when it ran none.
    command?: CommandOutput | null
    // A command stopped the rebase at this step.
    isAtCommand?: boolean
}

export interface AmendAndContinueResult extends ContinueResult {
    // False when the amend failed. `record` is then the amend's, and the rebase didn't continue.
    isAmended: boolean
    // The amend's record when `record` is the continue's. Null when nothing needed amending or the amend failed.
    amendRecord: CommandRecord | null
}

export type StageResult =
    | { kind: 'staged'; record: CommandRecord }
    // Nothing was staged, because these files still have conflict markers.
    | { kind: 'has-conflict-markers'; paths: string[] }

export interface RecentRepository {
    path: string
    name: string
    // Milliseconds since 1970, or null for a repository opened before GitLantern kept the time.
    openedAt: number | null
}

export interface StatusSummary {
    // Null when no branch is checked out.
    branchName: string | null
    hasChanges: boolean
    // Commits the upstream doesn't have yet; 0 when the branch has no upstream.
    aheadCount: number
}

export type RecentRepositoryStatus =
    | { kind: 'read'; summary: StatusSummary }
    | { kind: 'missing' }
    // The status couldn't be read.
    | { kind: 'unknown' }

export interface NamedCommit {
    commitHash: string
    shortHash: string
    summary: string
}

export type BisectStep = 'good' | 'bad' | 'skip' | 'reset'

export interface GitlanternApi {
    platform: string
    /** Checks the git that the gitSource setting picks and uses it if it works. */
    checkGit(): Promise<GitCheck>
    /** Checks the installed git without switching to it. */
    checkInstalledGit(): Promise<GitCheck>
    /** Asks for an installed git's location and checks it. Null when the user cancels. */
    chooseGitLocation(): Promise<GitCheck | null>
    /** Calls `listener` with the new check after the git in use changes. Returns a function that removes the listener. */
    onGitCheck(listener: (check: GitCheck) => void): () => void
    /** Most recently opened first. */
    recentRepositories(): Promise<RecentRepository[]>
    /** Reads one recent repository's status without running any program the user hasn't trusted. */
    readRecentRepositoryStatus(path: string): Promise<RecentRepositoryStatus>
    removeRecentRepository(path: string): Promise<void>
    /** Takes the recent repository at `path` off the list when `folder` holds a different repository to open in its place. */
    relocateRecentRepository(path: string, folder: string): Promise<void>
    /** Opens the system's file manager on a recent repository's folder. */
    openRecentRepositoryFolder(path: string): Promise<void>
    /** Opens the system's file manager on the folder of the repository open in this window. */
    openRepositoryFolder(): Promise<void>
    /** The editors that can open a repository. `searchAgain` looks for ones installed or removed since the last read. */
    readEditorChoices(searchAgain: boolean): Promise<EditorChoices>
    /** Asks for a program and lists the program among the editors. False when the user cancels. */
    chooseEditorProgram(): Promise<boolean>
    /** Calls `listener` after the editor changes in any window. Returns a function that removes the listener. */
    onEditorChoices(listener: (choices: EditorChoices) => void): () => void
    /** Opens the folder of the repository open in this window in the editor. */
    openRepositoryInEditor(): Promise<void>
    /**
     * Each other app installed on this computer, such as an editor, with the repositories recently opened in it that
     * aren't in GitLantern's recent list. An app hidden in settings is listed with no repositories. Empty while the editorRecents
     * setting is off.
     */
    editorRecents(): Promise<EditorRecents[]>
    chooseFolder(): Promise<string | null>
    /** The path of a dropped file or folder, or an empty string when `file` isn't on disk. */
    pathOfFile(file: File): string
    /** Opens the repository containing `folder`, which may be a file's path. */
    openRepository(folder: string): Promise<OpenResult>
    /**
     * Opens a window on the repository containing `folder` (which may be a file's path), or brings forward the window
     * already showing that repository.
     */
    openRepositoryInNewWindow(folder: string): Promise<void>
    /** Null when the app should start on the welcome screen. */
    openStartupRepository(): Promise<OpenResult | null>
    trustPendingRepository(): Promise<OpenResult>
    createRepository(folder: string): Promise<{ result: OpenResult; record: CommandRecord | null }>
    /** Clones into a new folder named after the URL inside `parentFolder`, and opens it. */
    cloneRepository(url: string, parentFolder: string): Promise<CloneResult>
    /** Stops the running clone and removes the folder it created. */
    cancelClone(): Promise<void>
    /** Calls `listener` with the newest line of git's progress output while a clone runs. Returns a function that removes the listener. */
    onCloneProgress(listener: (line: string) => void): () => void
    closeRepository(): Promise<void>
    /**
     * Calls `listener` when files or git's own data change in the open repository, while the refreshTrigger setting
     * is 'repository-change'. Returns a function that removes the listener.
     */
    onRepositoryChanged(listener: () => void): () => void
    readStatus(): Promise<RepositoryStatus>
    readBranches(): Promise<Branch[]>
    readRemoteBranches(): Promise<RemoteBranch[]>
    /** What a branch, tag or commit hash names now, or null when it names no commit. */
    readNamedCommit(place: RebasePlace): Promise<NamedCommit | null>
    /** The branch `branchName` was made from, or the upstream of that base branch if one is set; null when no base is found. */
    readBranchBase(branchName: string): Promise<CommitRef | null>
    /** Whether git accepts `branchName` as the name of a branch; doesn't check whether the name is taken. */
    isValidBranchName(branchName: string): Promise<boolean>
    /** In the order they're configured. */
    readRemotes(): Promise<Remote[]>
    /** Whether git accepts `remoteName` as the name of a remote; doesn't check whether the name is taken. */
    isValidRemoteName(remoteName: string): Promise<boolean>
    fetchRemote(remoteName: string): Promise<CommandRecord>
    addRemote(remoteName: string, url: string): Promise<CommandRecord>
    /** Renames the remote and then changes its URL, skipping what stays the same, and stops after a failure. */
    editRemote(remoteName: string, newName: string, newUrl: string): Promise<CommandRecord[]>
    removeRemote(remoteName: string): Promise<CommandRecord>
    saveRemoteListCollapsed(isCollapsed: boolean): Promise<void>
    /** Newest first. */
    readStashes(): Promise<Stash[]>
    saveStashListCollapsed(isCollapsed: boolean): Promise<void>
    /** Remembers which commits History shows in the open repository. */
    saveLogScope(scope: LogScope): Promise<void>
    /** The ignored files, with a wholly ignored folder as one path ending in a slash. */
    readIgnoredPaths(): Promise<string[]>
    /**
     * Makes a stash, and resolves to the records of the commands run, in order. With an empty `message`, git writes one.
     */
    pushStash(request: StashRequest): Promise<CommandRecord[]>
    /** `applyStash`, `popStash`, `dropStash`, `branchFromStash` and `restoreFromStash` fail when the list no longer has
     * `stash.hash` at `stash.index`. */
    applyStash(stash: StashReference): Promise<CommandRecord>
    /** Git keeps the stash when popping it stops on a conflict. */
    popStash(stash: StashReference): Promise<CommandRecord>
    dropStash(stash: StashReference): Promise<CommandRecord>
    dropAllStashes(): Promise<CommandRecord>
    /** Makes one working tree file match the stash. */
    restoreFromStash(stash: StashReference, change: FileChange): Promise<CommandRecord>
    readStashFiles(stashHash: string): Promise<StashFiles>
    /** Switches to the new branch and applies the stash there. Git drops the stash only if that succeeds. */
    branchFromStash(stash: StashReference, branchName: string): Promise<CommandRecord>
    /** Whether git accepts `branchName` as the name of a branch; doesn't check whether the name is taken. */
    isValidBranchName(branchName: string): Promise<boolean>
    readTags(): Promise<TagList>
    /** Whether git accepts `tagName` as the name of a tag; doesn't check whether the name is taken. */
    isValidTagName(tagName: string): Promise<boolean>
    createTag(request: TagRequest): Promise<CommandRecord>
    /** Pushes one tag to the remote tagRemoteOf picks. */
    pushTag(tagName: string): Promise<CommandRecord>
    /** With `alsoFromRemote`, deletes the tag on the remote tagRemoteOf picks first, and keeps it here if that fails. */
    deleteTag(tagName: string, alsoFromRemote: boolean): Promise<CommandRecord[]>
    saveCollapsedBranchGroups(groups: string[]): Promise<void>
    // Takes the path because the save for a closing form can run after another repository has opened.
    saveCommitDraft(repositoryPath: string, message: CommitMessage): Promise<void>
    saveBranchListCollapsed(isCollapsed: boolean): Promise<void>
    saveTagListCollapsed(isCollapsed: boolean): Promise<void>
    readDiff(
        change: FileChange,
        staged: boolean,
        showLarge: boolean,
        ignoreWhitespace: boolean
    ): Promise<FileDiff>
    /** One page of commits from `skip`; `minimumCount` makes the page hold at least that many, 0 for a normal page. */
    readCommitLog(scope: LogScope, search: string, skip: number, minimumCount: number): Promise<CommitLogPage>
    /** The commit that `revision` names to git, such as HEAD~1 or a branch, or null when it names none. */
    readRevisionCommit(revision: string): Promise<Commit | null>
    readCommitFiles(commitHash: string): Promise<FileChange[]>
    /** The commits that changed the file, from `fromCommit` when it isn't on the current branch. */
    readFileLog(path: string, fromCommit: string | null): Promise<FileLog>
    /** The newest `limit` entries of the reflog, or all of them when `limit` is null. */
    readReflog(source: ReflogSource, limit: number | null): Promise<Reflog>
    /** Deletes entries from a reflog. Rejects if any entry is no longer at the position it was read at. */
    deleteReflogEntries(source: ReflogSource, entries: ReflogEntryReference[]): Promise<CommandRecord>
    /** The stashes that were popped or dropped and that git hasn't deleted yet. */
    readOldStashes(): Promise<OldStashes>
    /** Adds a stash from readOldStashes back to the stash list, as the newest one. */
    restoreOldStash(commitHash: string): Promise<CommandRecord>
    /** The file on disk when `commitHash` is null; with `fromParent`, the version in the commit's first parent. */
    readFileBlame(path: string, commitHash: string | null, fromParent: boolean): Promise<FileBlame>
    readCommitDiff(
        commitHash: string,
        change: FileChange,
        showLarge: boolean,
        ignoreWhitespace: boolean
    ): Promise<FileDiff>
    /** Null when the compared branch no longer exists. */
    readComparisonSummary(comparison: BranchComparison): Promise<ComparisonSummary | null>
    readComparedCommits(
        comparison: BranchComparison,
        commits: ComparedCommits,
        skip: number,
        minimumCount: number
    ): Promise<CommitLogPage>
    /** The file's changes on the branch since it split off from the base. */
    readComparedFileDiff(
        comparison: BranchComparison,
        change: FileChange,
        showLarge: boolean,
        ignoreWhitespace: boolean
    ): Promise<FileDiff>
    /** The text of one version of a file, to show the lines a diff leaves out. */
    readFileSource(source: FileSource): Promise<string>
    /** Unless `allowConflictMarkers`, stages nothing when a conflicted file among `paths` still has conflict markers. */
    stageFiles(paths: string[], allowConflictMarkers: boolean): Promise<StageResult>
    /** Unless `allowConflictMarkers`, stages nothing when a conflicted file still has conflict markers. */
    stageAll(allowConflictMarkers: boolean): Promise<StageResult>
    /** Saves text over a file that has a conflict, without staging it. */
    writeConflictFile(path: string, text: string): Promise<void>
    /** Replaces conflicted files with one side's version, without staging them. */
    checkoutConflictSide(paths: string[], side: ConflictSide): Promise<CommandRecord>
    /** Deletes files and stages their deletion. */
    removeFiles(paths: string[]): Promise<CommandRecord>
    /** Commits the resolved files with this message and continues the operation git stopped in. */
    continueOperation(summary: string, description: string): Promise<ContinueResult>
    /** Amends HEAD as `commit` would, then continues the paused rebase. Fails unless the operation has a pause. */
    amendAndContinue(request: CommitRequest): Promise<AmendAndContinueResult>
    /** Leaves out the commit a rebase stopped at and continues. Fails unless the operation's canSkip is true. */
    skipOperation(): Promise<ContinueResult>
    abortOperation(): Promise<CommandRecord>
    /** Marks the checked out commit of the running bisect, skips it, or ends the bisect. */
    bisectStep(step: BisectStep): Promise<CommandRecord>
    unstageFiles(paths: string[]): Promise<CommandRecord>
    unstageAll(): Promise<CommandRecord>
    /** Throws away the unstaged changes to `paths`; new files go to the trash. Null when git didn't run. */
    restoreFiles(paths: string[]): Promise<CommandRecord | null>
    /** Stages, unstages or restores one hunk or some of its lines. Fails when the hunk is no longer in the diff. */
    applyPatch(request: PatchRequest): Promise<CommandRecord>
    commit(request: CommitRequest): Promise<CommandRecord>
    /** The commit HEAD points to. Fails in a repository with no commits. */
    readLastCommit(): Promise<LastCommit>
    // The message in the file commit.template names, or null when the setting is missing or the file can't be read.
    readCommitTemplate(): Promise<CommitMessage | null>
    /** Unix seconds for a date as `git commit --date` reads it, or null when git can't read it. */
    readDate(text: string): Promise<number | null>
    /** `isAskedByUser` is false for an automatic fetch, which never asks the user anything. */
    fetch(isAskedByUser: boolean): Promise<CommandRecord>
    readTypedCommandContext(): Promise<TypedCommandContext>
    /** Every git command and alias, for suggestions. */
    readTypedCommandNames(): Promise<CommandName[]>
    /** The subcommands and flags of a command, or with `subcommand` its flags. Empty for an alias. */
    readTypedCommandFlags(command: string, subcommand: string | null): Promise<CommandFlags>
    /** The branches, tags, remotes, stashes and changed files a command can name. */
    readTypedCommandArguments(): Promise<SuggestionNames>
    /** The view that shows everything a typed line asks for, or null when git's text has to. Runs nothing. */
    readCommandView(text: string): Promise<CommandView | null>
    /** A page of the commits of a `commits` view. Fails with git's error, and for options a view can't have. */
    readTypedLog(query: TypedLogQuery, skip: number, minimumCount: number): Promise<CommitLogPage>
    /** Lists a line under Recent without running it. A line that holds a secret is left out. */
    rememberTypedCommand(text: string): Promise<void>
    /** Runs a typed git command, or says what to answer first. Fails while another command or action runs. */
    runTypedCommand(text: string, options: TypedCommandOptions): Promise<TypedCommandResult>
    /**
     * Ends the check `runTypedCommand` makes before the command starts, with its connection and questions, so that the
     * call resolves with `cancelled`. Does nothing once the command has started.
     */
    cancelTypedCommandCheck(): Promise<void>
    /** The running or last typed command of the open repository, or null. */
    readTypedCommand(): Promise<TypedCommandState | null>
    /** Writes a line to the typed command's input. Does nothing when `id` isn't the running command. */
    answerTypedCommand(id: string, text: string): Promise<void>
    /** Closes the typed command's input. Does nothing when `id` isn't the running command. */
    endTypedCommandInput(id: string): Promise<void>
    /** Stops the typed command. Does nothing when `id` isn't the running command. */
    stopTypedCommand(id: string): Promise<void>
    /**
     * Calls `listener` when a typed command starts, prints and ends. Unless the state says `onlyReads`, read the
     * repository again only after `isRunning` turns false. Returns a function that removes the listener.
     */
    onTypedCommandChanged(listener: (state: TypedCommandState) => void): () => void
    /** Calls `listener` once for each typed command that ends, with its entry for the command history. */
    onTypedCommandRecord(listener: (record: CommandRecord) => void): () => void
    /** The question git is asking in this window, or null. */
    readGitQuestion(): Promise<GitQuestion | null>
    /** Answers the question with this id, or cancels it when `answer` is null. */
    answerGitQuestion(id: number, answer: GitQuestionAnswer | null): Promise<void>
    /** Calls `listener` when the question to show changes. Returns a function that removes the listener. */
    onGitQuestion(listener: (question: GitQuestion | null) => void): () => void
    /** Pulls the upstream. With `remote`, pulls that remote's branch of the same name once and keeps the upstream. */
    pull(mode: PullMode | null, remote?: string): Promise<PullResult>
    /** What merging the local branch into the current one would do, without changing any files. */
    readMergePreview(branchName: string): Promise<MergePreview>
    /** Merges or squashes a local branch into the current one, or rebases the current one onto it. */
    joinBranch(request: BranchJoinRequest): Promise<BranchJoinResult>
    /**
     * Stashes changes, then joins the branch. If git refuses again, the stash this made is applied again and dropped.
     * result is null when the stash failed.
     */
    stashAndJoinBranch(
        request: BranchJoinRequest,
        overwrittenPaths: string[]
    ): Promise<{ records: CommandRecord[]; result: BranchJoinResult | null }>
    abortBranchJoin(join: BranchJoin): Promise<CommandRecord>
    /**
     * Pushes the current branch, setting its upstream when it has none. With `remote`, a branch that has an upstream
     * is pushed to that remote once and keeps its upstream.
     */
    push(remote?: string): Promise<CommandRecord>
    /**
     * Makes a plain push of `branchName` go to `remote`. Returns null, without running anything, when the branch's own
     * setting already names that remote.
     */
    setBranchPushRemote(branchName: string, remote: string): Promise<CommandRecord | null>
    /** Makes `branchName` pull from `upstream`, such as origin/main, without changing which branch is checked out. */
    setBranchUpstream(branchName: string, upstream: string): Promise<CommandRecord>
    /** Pulls, then pushes if the pull worked. Returns the commands that ran. */
    pullThenPush(mode: PullMode): Promise<CommandRecord[]>
    switchBranch(target: SwitchTarget): Promise<SwitchResult>
    /** Stashes changes, then switches. If the switch still fails, the stash this made is applied again and dropped. */
    stashAndSwitch(target: SwitchTarget, overwrittenPaths: string[]): Promise<CommandRecord[]>
    /** Creates a branch at the current commit and switches to it. */
    createBranch(branchName: string): Promise<CommandRecord>
    /** Creates a branch at the tip of `startBranchName` without switching to it. */
    createBranchFrom(branchName: string, startBranchName: string): Promise<CommandRecord>
    /** The remote-tracking branch `branchName` follows, such as "origin/fix"; null when there's none. */
    readRemoteBranchOf(branchName: string): Promise<string | null>
    renameBranch(branchName: string, newName: string): Promise<CommandRecord>
    readBranchDeletion(branchName: string): Promise<BranchDeletion>
    /** Deletes `branchName`, after the remote branch it follows when `alsoDeleteRemoteBranch` is set; `force` uses -D. */
    deleteBranch(
        branchName: string,
        force: boolean,
        alsoDeleteRemoteBranch: boolean
    ): Promise<CommandRecord[]>
    /** Creates a branch at a commit, and switches to it when `request.switchToBranch`. */
    createBranchAt(request: BranchAtRequest): Promise<CommandRecord>
    /** Copies the commit's changes onto the current branch, or adds a commit that undoes them, with no edit of the message. */
    replayCommit(replay: CommitReplay, commitHash: string): Promise<CommitReplayResult>
    /** Moves the current branch to the commit. Soft keeps everything staged, mixed unstages everything, and hard discards all changes to tracked files. */
    resetBranch(request: ResetRequest): Promise<CommandRecord>
    /** Why the commit can't be rewritten. */
    readRewriteBlock(kind: RewriteKind, commitHash: string): Promise<RewriteBlock | null>
    readRewriteDetails(commitHash: string): Promise<RewriteDetails>
    /** Changes a commit's message, giving it and every later commit new hashes. */
    rewordCommit(request: RewriteRequest): Promise<RewriteResult>
    readDropDetails(commitHash: string): Promise<RewriteDetails>
    readDropPreview(commitHash: string): Promise<DropPreview>
    /** Removes a commit and its changes from the current branch. */
    dropCommit(request: DropRequest): Promise<DropResult>
    /** The commits an interactive rebase would list. */
    readRebaseList(from: RebaseListFrom): Promise<RebaseList>
    /** What running the list would run into. */
    readRebasePreview(request: RebaseRequest): Promise<RebasePreview>
    /** Rewrites the current branch as the list says. Can stop, to be continued or aborted. */
    runRebaseList(request: RebaseRequest): Promise<RebaseResult>
    /** The commits a stopped rebase hasn't reached. Fails when no rebase is stopped or nothing is left. */
    readRemainingCommits(): Promise<RemainingCommits>
    /** Writes the changed list for git to carry on with. */
    saveRemainingCommits(request: RemainingCommitsRequest): Promise<CommandRecord>
    /** Ends the command a rebase is running, so git stops there. */
    stopCommand(): Promise<void>
    /** Runs the command that stopped the rebase again, as given, and continues. */
    runCommandAgain(command: string): Promise<ContinueResult>
    /** What the running or last command of a rebase printed, or null when there is none. */
    readCommandOutput(): Promise<CommandOutput | null>
    /** The commands run in this repository during a rebase, newest first. */
    readRecentCommands(): Promise<string[]>
    /** Runs `listener` each time a rebase starts or finishes a command. Returns a function that stops it. */
    onCommandProgress(listener: () => void): () => void
    readSquashDetails(commitHash: string): Promise<SquashDetails>
    /** Makes one commit of a commit and the one before it, giving every later commit a new hash. */
    squashCommit(request: RewriteRequest): Promise<RewriteResult>
    /** Undoes the last commit and keeps its changes staged. Fails when the last commit is the first commit. */
    softResetLastCommit(): Promise<CommandRecord>
    /** Undoes the commit a rebase stopped to edit and keeps its changes unstaged. */
    splitCommit(): Promise<CommandRecord>
    /** The newest action Undo would take back and the newest Redo would do again. */
    readUndoState(): Promise<UndoState>
    /** Takes back the newest action, or with 'redo' does the newest undone action again. */
    undo(direction: UndoDirection): Promise<UndoOutcome>
    /** Replaces the upstream branch with the current one; see forcePushAction for what `checkIncludes` adds. */
    forcePush(checkIncludes: boolean): Promise<CommandRecord>
    /** What the upstream has that the current branch doesn't, as of the last fetch. */
    readRemoteOnlyCommits(): Promise<RemoteOnlyCommits>
    /** Up to 50 people to suggest as author or co-author, as "Name <email>", best suggestion first. */
    readAuthors(): Promise<string[]>
    saveIdentity(name: string, email: string): Promise<{ identity: Identity; records: CommandRecord[] }>
    /** Every setting in the system, global, local and worktree config files. Without an open repository, only the system and global files. */
    readGitConfig(): Promise<GitConfigSnapshot>
    /** The keys `git help --config` lists, with what changing each one does. */
    readGitConfigKeys(): Promise<DocumentedConfigKey[]>
    /** The description of a key, or null when git's documentation has none. A key with a placeholder, such as `remote.<name>.url`, describes its instances. */
    readGitConfigDescription(key: string): Promise<string | null>
    /** Runs `git config` for one change. The command fails with a nonzero exit code when git refuses it, such as for a file that can't be written. */
    changeGitConfig(change: GitConfigChange): Promise<CommandRecord>
    /** Saves changes to system settings, asking for an administrator's approval once if the files need it. */
    saveSystemGitConfig(changes: GitConfigChange[]): Promise<GitConfigSaveResult>
    /** Opens the config file of a scope in its default app, or in the text editor on macOS, creating an empty one if there is none. */
    openGitConfigFile(scope: ConfigFileScope): Promise<void>
    copyText(text: string): Promise<void>
    /** Copies the full path of a file in the repository and returns that path. */
    copyFullPath(path: string): Promise<string>
    /** Opens a file in the repository with the system's app, or shows it in its folder when `isOpenableFile` is false. */
    openFile(path: string): Promise<void>
    showFileInFolder(path: string): Promise<void>
    /** The paths in `paths` that are in the working tree now. */
    readExistingPaths(paths: string[]): Promise<string[]>
    /** Adds one line to the .gitignore in the repository's top folder, creating the file if needed. */
    addToGitignore(line: string): Promise<void>
    /**
     * Opens a read-only copy of a file as it was in a commit, or with `fromParent` just before it, the way openFile
     * opens a file.
     */
    openFileVersion(commitHash: string, path: string, fromParent: boolean): Promise<void>
    /** Tints the window controls like the dialog scrim when `open` is true, and restores them when false. */
    setDialogOpen(open: boolean): Promise<void>
    /** While a list is named, closing the window or quitting asks before the changes to that list are lost. */
    setRebaseListChanged(changedList: ChangedList | null): Promise<void>
    /** Tells the app menus which commands this window can run right now, so the others are greyed out, and which are checked. */
    setMenuState(state: MenuState): Promise<void>
    /** Runs a menu item by its `menuEntryId`, the way clicking it in the menu bar does. */
    runMenuItem(id: string): Promise<void>
    /** Calls `listener` with each menu command this window is asked to run. Returns a function that removes it. */
    onMenuCommand(listener: (command: MenuCommand) => void): () => void
    /** Calls `listener` with the percentage each time this window is zoomed. Returns a function that removes it. */
    onZoomChanged(listener: (percent: number) => void): () => void
    readAboutDetails(): Promise<AboutDetails>
    /** The software that ships inside GitLantern, with each license. */
    readOpenSourceNotices(): Promise<OpenSourceNotice[]>
    readSettings(): Promise<Settings>
    saveSetting<Key extends SettingKey>(key: Key, value: Settings[Key]): Promise<Settings>
    showLogs(): Promise<void>
    logWindowError(description: string): Promise<void>
    /** Resolves to false unless the system confirms it showed the notification. */
    showTestNotification(): Promise<boolean>
    /** Opens the system's notification settings. Windows only. */
    openNotificationSettings(): Promise<void>
    /** What the push popup calling this shows. Like the three methods below, it works only in a push popup. */
    readPushPopup(): Promise<PushPopupContent>
    /** Resizes the popup to `height` pixels, and shows the popup the first time. */
    fitPushPopup(height: number): Promise<void>
    closePushPopup(): Promise<void>
    /** Opens GitLantern on the popup's repository and closes the popup. */
    openFromPushPopup(): Promise<void>
    readUpdateStatus(): Promise<UpdateStatus>
    checkForUpdates(): Promise<void>
    downloadUpdate(): Promise<void>
    installUpdate(): Promise<void>
    /** Returns a function that stops the listening. */
    onUpdateStatus(listener: (status: UpdateStatus) => void): () => void
    /** Oldest first. */
    readNotifications(): Promise<Notification[]>
    raiseNotification(severity: Severity, message: string, source?: string): Promise<void>
    resolveNotifications(source: string): Promise<void>
    dismissNotification(id: number): Promise<void>
    /** Hides the banner and keeps the notification in the list. */
    dismissNotificationBanner(id: number): Promise<void>
    dismissAllNotifications(): Promise<void>
    /** Returns a function that stops the listening. */
    onNotifications(listener: (notifications: Notification[]) => void): () => void
}

export const IPC_CHANNELS = {
    checkGit: 'git:check',
    checkInstalledGit: 'git:check-installed',
    chooseGitLocation: 'git:choose-location',
    gitCheckChanged: 'git:check-changed',
    recentRepositories: 'repository:recent',
    readRecentRepositoryStatus: 'repository:recent-status',
    removeRecentRepository: 'repository:remove-recent',
    relocateRecentRepository: 'repository:relocate-recent',
    openRecentRepositoryFolder: 'repository:open-recent-folder',
    openRepositoryFolder: 'repository:open-folder',
    readEditorChoices: 'editor:read-choices',
    chooseEditorProgram: 'editor:choose-program',
    editorChoicesChanged: 'editor:choices-changed',
    openRepositoryInEditor: 'editor:open-repository',
    editorRecents: 'repository:editor-recents',
    chooseFolder: 'repository:choose-folder',
    openRepository: 'repository:open',
    openRepositoryInNewWindow: 'repository:open-in-new-window',
    openStartupRepository: 'repository:open-startup',
    trustPendingRepository: 'repository:trust-pending',
    createRepository: 'repository:create',
    cloneRepository: 'repository:clone',
    cancelClone: 'repository:cancel-clone',
    cloneProgressChanged: 'repository:clone-progress-changed',
    readTypedCommandContext: 'typed-command:context',
    readTypedCommandNames: 'typed-command:names',
    readTypedCommandFlags: 'typed-command:flags',
    readTypedCommandArguments: 'typed-command:arguments',
    readCommandView: 'typed-command:view',
    readTypedLog: 'typed-command:log',
    rememberTypedCommand: 'typed-command:remember',
    runTypedCommand: 'typed-command:run',
    cancelTypedCommandCheck: 'typed-command:cancel-check',
    readTypedCommand: 'typed-command:read',
    answerTypedCommand: 'typed-command:answer',
    endTypedCommandInput: 'typed-command:end-input',
    stopTypedCommand: 'typed-command:stop',
    typedCommandChanged: 'typed-command:changed',
    typedCommandRecorded: 'typed-command:recorded',
    gitQuestionChanged: 'git-question:changed',
    readGitQuestion: 'git-question:read',
    answerGitQuestion: 'git-question:answer',
    closeRepository: 'repository:close',
    repositoryChanged: 'repository:changed',
    readStatus: 'repository:status',
    readBranches: 'repository:branches',
    readRemoteBranches: 'repository:remote-branches',
    readNamedCommit: 'repository:named-commit',
    readBranchBase: 'repository:branch-base',
    readRemotes: 'repository:remotes',
    isValidRemoteName: 'repository:is-valid-remote-name',
    fetchRemote: 'repository:fetch-remote',
    addRemote: 'repository:add-remote',
    editRemote: 'repository:edit-remote',
    removeRemote: 'repository:remove-remote',
    saveRemoteListCollapsed: 'repository:save-remote-list-collapsed',
    readStashes: 'repository:stashes',
    saveStashListCollapsed: 'repository:save-stash-list-collapsed',
    saveLogScope: 'repository:save-log-scope',
    readIgnoredPaths: 'repository:read-ignored-paths',
    pushStash: 'repository:push-stash',
    applyStash: 'repository:apply-stash',
    popStash: 'repository:pop-stash',
    dropStash: 'repository:drop-stash',
    dropAllStashes: 'repository:drop-all-stashes',
    restoreFromStash: 'repository:restore-from-stash',
    readStashFiles: 'repository:stash-files',
    branchFromStash: 'repository:branch-from-stash',
    isValidBranchName: 'repository:is-valid-branch-name',
    readTags: 'repository:tags',
    isValidTagName: 'repository:is-valid-tag-name',
    createTag: 'repository:create-tag',
    pushTag: 'repository:push-tag',
    deleteTag: 'repository:delete-tag',
    saveCollapsedBranchGroups: 'repository:save-collapsed-branch-groups',
    saveCommitDraft: 'repository:save-commit-draft',
    saveBranchListCollapsed: 'repository:save-branch-list-collapsed',
    saveTagListCollapsed: 'repository:save-tag-list-collapsed',
    readDiff: 'repository:diff',
    readCommitLog: 'repository:commit-log',
    readRevisionCommit: 'repository:revision-commit',
    readCommitFiles: 'repository:commit-files',
    readFileLog: 'repository:file-log',
    readReflog: 'repository:reflog',
    deleteReflogEntries: 'repository:delete-reflog-entries',
    readOldStashes: 'repository:old-stashes',
    restoreOldStash: 'repository:restore-old-stash',
    readFileBlame: 'repository:file-blame',
    readCommitDiff: 'repository:commit-diff',
    readComparisonSummary: 'repository:comparison-summary',
    readComparedCommits: 'repository:compared-commits',
    readComparedFileDiff: 'repository:compared-file-diff',
    readFileSource: 'repository:file-source',
    stageFiles: 'repository:stage-files',
    stageAll: 'repository:stage-all',
    writeConflictFile: 'repository:write-conflict-file',
    checkoutConflictSide: 'repository:checkout-conflict-side',
    removeFiles: 'repository:remove-files',
    continueOperation: 'repository:continue-operation',
    amendAndContinue: 'repository:amend-and-continue',
    skipOperation: 'repository:skip-operation',
    abortOperation: 'repository:abort-operation',
    bisectStep: 'repository:bisect-step',
    unstageFiles: 'repository:unstage-files',
    unstageAll: 'repository:unstage-all',
    restoreFiles: 'repository:restore-files',
    applyPatch: 'repository:apply-patch',
    commit: 'repository:commit',
    readLastCommit: 'repository:last-commit',
    readCommitTemplate: 'repository:commit-template',
    readDate: 'git:read-date',
    fetch: 'repository:fetch',
    pull: 'repository:pull',
    readMergePreview: 'repository:read-merge-preview',
    joinBranch: 'repository:join-branch',
    stashAndJoinBranch: 'repository:stash-and-join-branch',
    abortBranchJoin: 'repository:abort-branch-join',
    push: 'repository:push',
    setBranchPushRemote: 'repository:set-branch-push-remote',
    setBranchUpstream: 'repository:set-branch-upstream',
    pullThenPush: 'repository:pull-then-push',
    switchBranch: 'repository:switch-branch',
    stashAndSwitch: 'repository:stash-and-switch',
    createBranch: 'repository:create-branch',
    createBranchFrom: 'repository:create-branch-from',
    readRemoteBranchOf: 'repository:read-remote-branch-of',
    renameBranch: 'repository:rename-branch',
    readBranchDeletion: 'repository:read-branch-deletion',
    deleteBranch: 'repository:delete-branch',
    createBranchAt: 'repository:create-branch-at',
    replayCommit: 'repository:replay-commit',
    resetBranch: 'repository:reset-branch',
    readRewriteBlock: 'repository:rewrite-block',
    readRewriteDetails: 'repository:rewrite-details',
    rewordCommit: 'repository:reword-commit',
    readDropDetails: 'repository:drop-details',
    readDropPreview: 'repository:drop-preview',
    dropCommit: 'repository:drop-commit',
    readRebaseList: 'repository:read-rebase-list',
    readRebasePreview: 'repository:rebase-preview',
    runRebaseList: 'repository:run-rebase-list',
    readRemainingCommits: 'repository:read-remaining-commits',
    saveRemainingCommits: 'repository:save-remaining-commits',
    stopCommand: 'repository:stop-command',
    runCommandAgain: 'repository:run-command-again',
    readCommandOutput: 'repository:read-command-output',
    readRecentCommands: 'repository:read-recent-commands',
    commandProgressChanged: 'repository:command-progress-changed',
    readSquashDetails: 'repository:squash-details',
    squashCommit: 'repository:squash-commit',
    softResetLastCommit: 'repository:soft-reset-last-commit',
    splitCommit: 'repository:split-commit',
    readUndoState: 'repository:read-undo-state',
    undo: 'repository:undo',
    forcePush: 'repository:force-push',
    readRemoteOnlyCommits: 'repository:remote-only-commits',
    readAuthors: 'repository:authors',
    saveIdentity: 'git:save-identity',
    readGitConfig: 'git:read-config',
    readGitConfigKeys: 'git:read-config-keys',
    readGitConfigDescription: 'git:read-config-description',
    changeGitConfig: 'git:change-config',
    saveSystemGitConfig: 'git:save-system-config',
    openGitConfigFile: 'git:open-config-file',
    copyText: 'clipboard:copy-text',
    copyFullPath: 'clipboard:copy-full-path',
    openFile: 'repository:open-file',
    showFileInFolder: 'repository:show-file-in-folder',
    readExistingPaths: 'repository:existing-paths',
    addToGitignore: 'repository:add-to-gitignore',
    openFileVersion: 'repository:open-file-version',
    setDialogOpen: 'window:set-dialog-open',
    setRebaseListChanged: 'window:set-rebase-list-changed',
    setMenuState: 'menu:set-state',
    runMenuItem: 'menu:run-item',
    menuCommand: 'menu:command',
    zoomChanged: 'menu:zoom-changed',
    readOpenSourceNotices: 'app:open-source-notices',
    readAboutDetails: 'app:about-details',
    readSettings: 'settings:read',
    saveSetting: 'settings:save',
    showLogs: 'logs:show',
    logWindowError: 'logs:window-error',
    showTestNotification: 'push-alerts:test-notification',
    openNotificationSettings: 'push-alerts:open-notification-settings',
    readPushPopup: 'push-popup:read',
    fitPushPopup: 'push-popup:fit',
    closePushPopup: 'push-popup:close',
    openFromPushPopup: 'push-popup:open-app',
    readUpdateStatus: 'updates:status',
    checkForUpdates: 'updates:check',
    downloadUpdate: 'updates:download',
    installUpdate: 'updates:install',
    updateStatusChanged: 'updates:status-changed',
    readNotifications: 'notifications:read',
    raiseNotification: 'notifications:raise',
    resolveNotifications: 'notifications:resolve',
    dismissNotification: 'notifications:dismiss',
    dismissNotificationBanner: 'notifications:dismiss-banner',
    dismissAllNotifications: 'notifications:dismiss-all',
    notificationsChanged: 'notifications:changed'
} as const
