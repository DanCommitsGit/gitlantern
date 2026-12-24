import type { CommitMessage } from './commit-message'
import type { RebaseCommitLine, RebaseListRow } from './rebase-list'

// The commits a stopped rebase hasn't reached, and how they are changed.

export type RemainingLine =
    | RebaseCommitLine
    | { kind: 'merge'; commitHash: string }
    // Another line of git's list, such as "exec npm test" or "break". It stays where it is, and commits can pass it.
    | { kind: 'command'; id: string; text: string; command?: string }

/** Lines that commits can be moved within, oldest first. A merge is only ever a stretch's first line, and stays first. */
export interface RemainingStretch {
    lines: RemainingLine[]
    // Whether the first commit can be squashed into what comes before it: the stopped commit, or the stretch's merge.
    canFoldFirst: boolean
}

export interface RemainingCommits {
    // Names the state of git's list that was read. Saving fails when git's list has changed since.
    listId: string
    // null when no branch was checked out when the rebase started.
    branchName: string | null
    // The commit git stopped at, or the commit at HEAD when none is waiting.
    stoppedAt: RebaseListRow
    // The message for the stopped commit with the lines that go into it, or null for git's default.
    stoppedMessage: CommitMessage | null
    // Oldest first. The first one follows the stopped commit.
    stretches: RemainingStretch[]
    // The commits and merges of `stretches`, newest first.
    rows: RebaseListRow[]
}

export interface RemainingCommitsRequest {
    listId: string
    stoppedMessage: CommitMessage | null
    // As many stretches as were read, each with its own lines in any order the stretch allows.
    stretches: RemainingLine[][]
}
