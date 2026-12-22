import type { CommandRecord } from './command-record'
import type { CommitMessage } from './commit-message'

/** Each rewritten commit's old hash with its new one. */
export type NewHashes = Record<string, string>

/** Why a commit can't be rewritten. */
export type RewriteBlock = 'not-on-current-branch'

/** For each way of rewriting a commit, why it can't be done, or null when it can. */
export interface RewriteBlocks {
    reword: RewriteBlock | null
}

/** What there is to know about a commit before rewriting it. */
export interface RewriteDetails {
    message: CommitMessage
    headHash: string
    // The first parent; null for the first commit.
    parentHash: string | null
    // Whether the commit or a later one is a merge.
    hasMerge: boolean
    // The remote of the current branch's upstream or push branch that has the commit, or null.
    pushedTo: string | null
    // The other local branches and the tags that keep the old commit.
    keptBy: string[]
}

export interface RewordRequest {
    commitHash: string
    // The commit HEAD pointed to when the dialog opened.
    headHash: string
    message: CommitMessage
}

export interface RewordResult {
    record: CommandRecord
    // null when nothing changed.
    newHashes: NewHashes | null
}
