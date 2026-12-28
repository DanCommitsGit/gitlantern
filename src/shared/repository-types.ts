import type { RunningCommand } from './rebase-command'
import type { PublishTarget } from './git-actions'

export type FileStatus = 'M' | 'A' | 'D' | 'R' | 'C' | 'T' | 'U' | '?'

export interface FileChange {
    path: string
    status: FileStatus
    originalPath?: string
}

// Where a running `git bisect` stands. The terms are the words it uses for good and bad.
// `markedAs` is the mark the commit already has.
export type Bisect = { goodTerm: string; badTerm: string; hasCommitsOnNoBranch: boolean } & (
    | { step: 'mark'; missing: 'good' | 'bad' | 'both'; commit: ShortCommit; markedAs: 'good' | 'bad' | null }
    // `commit` is the checked out one, which a mark applies to.
    | { step: 'test'; commit: ShortCommit; markedAs: 'good' | 'bad' | null; stepsLeft: number }
    | { step: 'found'; commitHash: string; commit: ShortCommit }
    // Only skipped commits are left to test.
    | { step: 'undecided'; commitCount: number }
    // The marks leave no commit to test or to name.
    | { step: 'stuck' }
)

export interface RepositoryStatus {
    // null when not on a branch.
    branchName: string | null
    hasCommits: boolean
    // The commit HEAD points to; null in a repository without commits.
    headHash: string | null
    // The remote branch the current branch follows, such as "origin/main"; null when it follows none.
    upstream: string | null
    remotes: string[]
    // The remote named by branch.<name>.pushRemote for the current branch; null when it is not set.
    branchPushRemote: string | null
    // The remote named by remote.pushDefault, which every branch without its own pushRemote pushes to; null when it is not set.
    allBranchesPushRemote: string | null
    unstaged: FileChange[]
    staged: FileChange[]
    // The merge, rebase, cherry-pick or revert git stopped in the middle of, or null; see readOperation.
    operation: Operation | null
    bisect: Bisect | null
    // Set while a typed command that changes something runs, when nothing else can be changed.
    isTypedCommandRunning?: boolean
}

export const OPERATION_KINDS = ['merge', 'rebase', 'cherry-pick', 'revert'] as const

export type OperationKind = (typeof OPERATION_KINDS)[number]

export interface Operation {
    kind: OperationKind
    // Set while git is running a rebase that has a command, when nothing can be changed. `command` is null between
    // commands.
    running?: { command: RunningCommand | null }
    // What git calls ours: the current branch, or during a rebase the branch being rebased onto.
    oursName: string
    // What git calls theirs: the branch being merged or rebased, or the commit being picked or reverted.
    theirsName: string
    // The commit git stopped at, or null, as for a merge.
    stoppedAt: ShortCommit | null
    // The message git prepared for the commit `--continue` makes.
    message: { summary: string; description: string }
    // How many files differ from what git left when it stopped; null if unknown.
    changedSinceStopCount: number | null
    // Whether `git rebase --skip` would leave out the commit git stopped at.
    canSkip: boolean
    // Whether anything was committed, amended, reset or resolved since the rebase started, which aborting undoes.
    hasEarlierWork: boolean
    // Set for a rebase onto the branch's own history. branchName is null with no branch checked out.
    inPlace?: { branchName: string | null }
    // The branch or commit being merged, set when a rebase stopped on a merge.
    mergedName?: string
    // Set when a rebase has made the `stoppedAt` merge again and stopped on the edits from the old merge commit.
    // Skipping there keeps the new merge.
    isAtMergeEdits?: true
    // Set when a rebase stopped with no commit waiting and no conflict, so the commit form makes new commits.
    pause?: Pause
    // How many lines of a rebase's list still make or change a commit. Missing for a rebase with no list.
    commitsLeft?: number
    // Whether a rebase's list still names a commit or merge, dropped ones included, so it can still be changed.
    hasRemainingCommits?: boolean
    // How many lines of the list git has run. Saving the remaining commits doesn't change it.
    stepsDone?: number
}

export type PauseReason =
    // An `edit` line, or a `reword` whose message a hook refused.
    | { why: 'edit' }
    // A command of the list stopped the rebase.
    | {
          why: 'command'
          command: string
          // `left-changes` is a command that succeeded and left changed files. `unknown` is one GitLantern didn't
          // see the end of, such as one run from a terminal.
          outcome: 'failed' | 'stopped' | 'left-changes' | 'unknown'
          // The commit it ran after, which is HEAD, or null when it ran before any commit.
          after: ShortCommit | null
          // Whether git runs the command again on Continue, as with rebase.rescheduleFailedExec.
          isRescheduled: boolean
      }
    // `commit` couldn't start, as when an untracked file is in the way.
    | { why: 'before-commit'; commit: ShortCommit }
    // `commit` is HEAD, as after a `break` line or a conflict committed in a terminal.
    | { why: 'after-commit'; commit: ShortCommit }

export type Pause = PauseReason & {
    // Whether nothing was committed, amended or reset since git stopped.
    isUntouched: boolean
    // Whether git stopped to edit a one-parent commit that can still be taken apart.
    canSplit: boolean
    // The message of HEAD, or the new message still waiting to be committed there.
    headMessage: { summary: string; description: string }
}

export interface ShortCommit {
    shortHash: string
    summary: string
}

export interface RemoteOnlyCommits {
    // Commits the upstream has and the current branch doesn't, newest first.
    commits: ShortCommit[]
    // True when every one of them was replaced on this computer, as after amending a pushed commit.
    replacedHere: boolean
    headShortHash: string
    // Where a force push sends the current branch.
    upstreamTarget: PublishTarget
}

export interface Branch {
    name: string
    // Commits this branch and its upstream don't share; both 0 without an upstream.
    ahead: number
    behind: number
    // Unix seconds of the tip commit.
    committedAt: number
    // The branch this one follows, such as "origin/main" or "main" for a local branch; null when it follows none.
    upstream: string | null
    // The remote the upstream is on; null without an upstream or with one on a local branch.
    pullRemote: string | null
    // The remote a plain `git push` of this branch goes to: branch.<name>.pushRemote, else remote.pushDefault, else
    // the upstream's remote. Null when none applies or the remote it names doesn't exist.
    pushRemote: string | null
}

export interface RemoteBranch {
    // Starts with the remote's name, such as "origin/main".
    name: string
    // Unix seconds of the tip commit.
    committedAt: number
}

export interface Remote {
    name: string
    // As configured, so it can hold a user name and token; show it through withoutUrlCredentials.
    url: string
    // The URL git connects to, after url.<base>.insteadOf and SSH host aliases. Can hold credentials too.
    connectionUrl: string
    // The remote's branches as of the last fetch, sorted by name.
    branches: RemoteBranch[]
    // Local branches whose upstream is on this remote.
    trackingBranchNames: string[]
}

export interface Tag {
    name: string
    // The commit the tag points to.
    commitHash: string
    // An annotated tag has a message, tagger and date of its own; a lightweight tag is only a name.
    isAnnotated: boolean
    // The annotated tag's first message line; empty for a lightweight tag.
    subject: string
    // Unix seconds the annotated tag was made, or of the commit for a lightweight tag.
    createdAt: number
    // Whether the tag remote has a tag of this name, as of the last fetch or push; null when not known.
    isOnRemote: boolean | null
}

export interface TagList {
    // Newest first.
    tags: Omit<Tag, 'isOnRemote'>[]
    // The tag names `remote` had at the last fetch or push; null before the first of those, with no remote, or when the remote couldn't be reached.
    remoteTags: { remote: string; names: string[] } | null
}

export interface Stash {
    // The stash's commit.
    hash: string
    // Position in `git stash list`; 0 is the newest stash.
    index: number
    // The message git saved, without its "On <branch>:" prefix. A stash made without a message reads "WIP <short hash> <subject>".
    message: string
    // The branch the stash was made on; null when git didn't record one or HEAD was detached.
    branchName: string | null
    authorName: string
    authorEmail: string
    // ISO 8601.
    authorDate: string
    // Whether git's stash.index setting asks Pop and Apply to stage again what was staged.
    gitRestages: boolean
}

// Names a stash by its position and its commit, so an action can tell when the list changed since it was read.
export type StashReference = Pick<Stash, 'hash' | 'index'>

export interface DiffLine {
    kind: 'context' | 'added' | 'removed' | 'no-newline'
    oldLineNumber: number | null
    newLineNumber: number | null
    text: string
}

export interface DiffHunk {
    header: string
    lines: DiffLine[]
}

/** A file as it is on disk, or a git object such as `:0:a.txt` (the staged version) or `<commit>:a.txt`. */
export type FileSource = { kind: 'working-tree'; path: string } | { kind: 'object'; objectName: string }

export type FileDiff =
    // reachesEndOfFile: the last hunk ends at the last line of both versions.
    // ignoresWhitespace: read with -w, so a patch can't be built from these hunks.
    // oldSource: where the old version of the file is read from, null when there is none, such as for an added or
    // untracked file.
    // newSource: where the new side's lines come from, null for a deleted file.
    // newLineCount: how many lines the new side has, null when it couldn't be read.
    | {
          kind: 'text'
          hunks: DiffHunk[]
          reachesEndOfFile: boolean
          ignoresWhitespace: boolean
          oldSource: FileSource | null
          newSource: FileSource | null
          newLineCount: number | null
      }
    // Read with -w, and every change is to whitespace.
    | { kind: 'whitespace-only' }
    | { kind: 'binary'; details: string }
    | { kind: 'no-content-change'; details: string }
    | { kind: 'too-large'; lineCount: number }
    | { kind: 'conflict'; conflict: ConflictFile }

export type ConflictFile =
    // ours and theirs are the two versions git merged, null when one isn't text.
    | { kind: 'text'; text: string; markerSize: number; ours: string | null; theirs: string | null }
    | { kind: 'binary' }
    | { kind: 'deleted'; deletedBy: 'ours' | 'theirs' | 'both' }

export interface StashFiles {
    /** Untracked files have the status '?'. */
    files: FileChange[]
    /** The commit that holds the untracked files, or null when the stash has none. */
    untrackedCommitHash: string | null
}
