import type { CommandRecord } from './command-record'
import type { CommitMessage } from './commit-message'

/** Each rewritten commit's old hash with its new one. */
export type NewHashes = Record<string, string>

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
    // The other local branches and the tags that keep the old commit, leaving out movableBranches.
    keptBy: string[]
    // The local branches that can be moved along with the commits they point at.
    movableBranches: string[]
    // What the "move other branches" checkbox starts as.
    movesBranchesByDefault: boolean
}

/**
 * What there is to know before squashing a commit. `message` is the one offered for the new commit, and the other
 * inherited fields are about the previous commit.
 */
export interface SquashDetails extends RewriteDetails {
    previousHash: string
    previousSummary: string
    commitSummary: string
}

export interface RewriteRequest {
    commitHash: string
    // The commit HEAD pointed to when the dialog opened.
    headHash: string
    message: CommitMessage
    movesOtherBranches: boolean
}

export interface RewriteResult {
    record: CommandRecord
    // null when nothing changed.
    newHashes: NewHashes | null
}

export interface DropPreview {
    // The files git's rebase is expected to stop on; empty when none, or when they can't be known.
    expectedConflicts: string[]
    willStash: boolean
}

export interface DropRequest {
    commitHash: string
    // The commit HEAD pointed to when the dialog opened.
    headHash: string
    movesOtherBranches: boolean
}

export interface DropResult extends RewriteResult {
    // Git stopped partway, to be continued or aborted.
    isStopped: boolean
    hasConflicts: boolean
    // The drop is done, and the uncommitted changes conflicted on the way back and are also in Stashes.
    hasStashConflict: boolean
}
