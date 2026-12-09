import type { CommandRecord } from './command-record'
import type { FileChange } from './repository-types'

export const LOG_SCOPES = ['all-branches', 'this-branch', 'first-parent'] as const

export type LogScope = (typeof LOG_SCOPES)[number]

export interface CommitRef {
    // 'head' is the branch HEAD is on, or HEAD itself when not on a branch.
    kind: 'head' | 'branch' | 'remote' | 'tag'
    name: string
}

export interface Commit {
    hash: string
    parentHashes: string[]
    refs: CommitRef[]
    subject: string
    body: string
    authorName: string
    authorEmail: string
    // ISO 8601.
    authorDate: string
    // ISO 8601. Later than authorDate when the commit was rewritten, as by a rebase or amend.
    committerDate: string
    // Only in a list of both sides of a comparison: which branch alone has the commit.
    side?: 'base' | 'branch'
    // Only in a file's history: how the commit changed the file, with the file's path in that commit. Missing for a
    // merge commit, which changes the file only by joining its parents.
    file?: FileChange
}

/** The commits that changed one file. */
export interface FileLog {
    commits: Commit[]
    // The commit the history was read back from, when it isn't on the current branch; null for the current branch.
    startHash: string | null
    record: CommandRecord
}

/** A commit named in a blame, with what its tooltip shows. */
export interface BlameCommit {
    hash: string
    summary: string
    authorName: string
    authorEmail: string
    // ISO 8601.
    authorDate: string
}

export interface BlameLine {
    // null for a line that isn't committed yet.
    commitHash: string | null
    text: string
}

export type FileBlame =
    | {
          kind: 'text'
          lines: BlameLine[]
          commits: Record<string, BlameCommit>
          record: CommandRecord
      }
    | { kind: 'binary'; record: CommandRecord }

export interface CommitLogPage {
    commits: Commit[]
    hasMore: boolean
    // Only the first page of a log without a search has one.
    record: CommandRecord | null
}
