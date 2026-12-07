import type { PublishTarget } from './git-actions'

export type FileStatus = 'M' | 'A' | 'D' | 'R' | 'C' | 'T' | 'U' | '?'

export interface FileChange {
    path: string
    status: FileStatus
    originalPath?: string
}

export interface RepositoryStatus {
    // null when not on a branch.
    branchName: string | null
    hasCommits: boolean
    // The commit HEAD points to; null in a repository without commits.
    headHash: string | null
    // The remote branch the current branch follows, such as "origin/main"; null when it follows none.
    upstream: string | null
    remotes: string[]
    unstaged: FileChange[]
    staged: FileChange[]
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
}

export interface RemoteBranch {
    // Starts with the remote's name, such as "origin/main".
    name: string
    // Unix seconds of the tip commit.
    committedAt: number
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

export type FileDiff =
    // reachesEndOfFile: the last hunk ends at the last line of both versions.
    | { kind: 'text'; hunks: DiffHunk[]; reachesEndOfFile: boolean }
    | { kind: 'binary'; details: string }
    | { kind: 'no-content-change'; details: string }
    | { kind: 'too-large'; lineCount: number }
    | { kind: 'conflict' }
