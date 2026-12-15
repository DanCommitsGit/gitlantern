import type { CommandRecord } from './command-record'
import type { Commit } from './history-types'

/** Whose reflog: HEAD's, a local branch's, or a remote branch's, such as origin/main. */
export type ReflogSource = { kind: 'head' } | { kind: 'branch' | 'remote'; name: string }

/** One move of HEAD or a branch. A rebase is one move, apart from what was done while the rebase was paused. */
export interface ReflogMove {
    // How git names the newest reflog entry of the move, such as "HEAD@{3}".
    selector: string
    // The commit HEAD or the branch pointed to after the move.
    commit: Commit
    // What git recorded, such as "reset: moving to HEAD~2". Empty when git recorded nothing.
    message: string
    // When the move happened, in seconds since 1970.
    time: number
    // The branch the move was on; null when HEAD wasn't on a branch or the branch isn't known.
    branchName: string | null
    // How many commits a reset took off and put on, when known.
    reset?: { removed: number; added: number }
    // True when no branch, tag or HEAD has the commit or a copy from an amend or rebase.
    isLost: boolean
}

export interface Reflog {
    // Newest first.
    moves: ReflogMove[]
    // True when the reflog has entries older than the ones read.
    hasMore: boolean
    record: CommandRecord
}

export interface OldStashes {
    // The commit git made for each stash that is no longer in the stash list, newest first.
    stashes: Commit[]
    record: CommandRecord
}
