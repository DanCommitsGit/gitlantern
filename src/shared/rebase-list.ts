import { splitCommitMessage, squashedMessage, type CommitMessage } from './commit-message'
import type { Commit } from './history-types'
import type { DropResult, NewHashes } from './rewrite-types'

export const REBASE_ACTIONS = ['pick', 'reword', 'edit', 'squash', 'fixup', 'drop'] as const

export type RebaseAction = (typeof REBASE_ACTIONS)[number]

export interface RebaseCommitLine {
    kind: 'commit'
    action: RebaseAction
    commitHash: string
    // The new message, or null to keep the one the commit has. A squash or fixup line holds none: the message of the
    // commit they fold into is the message of them all, and null there means git's default.
    message: CommitMessage | null
}

export type RebaseLine = RebaseCommitLine | { kind: 'merge'; commitHash: string }

export interface RebaseRequest {
    // The commit HEAD pointed to when the list was read.
    headHash: string
    // null when the list starts at the first commit.
    baseHash: string | null
    // Oldest first, as git lists them, with every listed commit once.
    lines: RebaseLine[]
    movesOtherBranches: boolean
}

export interface RebaseListRow extends Commit {
    isMerge: boolean
    message: CommitMessage
}

/** The commits from HEAD back to a base along first parents, and what rewriting them would touch. */
export interface RebaseList {
    headHash: string
    // null when no branch is checked out.
    branchName: string | null
    baseHash: string | null
    // Newest first.
    rows: RebaseListRow[]
    hasOlder: boolean
    // The remote of the current branch's upstream or push branch that has some of the rows, or null.
    pushedTo: string | null
    pushedHashes: string[]
    // For each row, the other local branches and the tags that have it.
    keptBy: Record<string, string[]>
    // For each commit that would be rewritten, rows and merged ones, the local branches at it that can move with it.
    movableBranches: Record<string, string[]>
    movesBranchesByDefault: boolean
    // Whether fixup! and squash! commits start next to their targets.
    placesFixups: boolean
}

export type RebaseListFrom = { oldestHash: string } | { count: number } | { unpushed: true }

export interface RebasePreview {
    // The first commit that conflicts. `paths` is empty when git names no file.
    conflict: { commitHash: string; paths: string[] } | null
    willStash: boolean
}

export type RebaseResult = DropResult & {
    newHashes: NewHashes | null
    // Git stopped at a commit set to Edit, with nothing gone wrong.
    isAtEdit: boolean
}

// What is asked before a changed list is thrown away.
export const DISCARD_REBASE_QUESTION = {
    title: 'Discard this rebase?',
    detail: 'Your changes to the list will be lost. No commits have changed.'
}

export type RebaseLineProblem = 'nothing-to-fold-into' | 'no-commits'

export function isFold(line: RebaseLine): line is RebaseCommitLine {
    return line.kind === 'commit' && (line.action === 'squash' || line.action === 'fixup')
}

export function isDrop(line: RebaseLine): boolean {
    return line.kind === 'commit' && line.action === 'drop'
}

/** Why the list can't start, or null when it can. */
export function rebaseLineProblem(
    lines: readonly RebaseLine[],
    baseHash: string | null
): RebaseLineProblem | null {
    let hasCommit = false
    for (const line of lines) {
        if (isDrop(line)) continue
        if (isFold(line) && !hasCommit) return 'nothing-to-fold-into'
        hasCommit = true
    }
    return !hasCommit && baseHash === null ? 'no-commits' : null
}

/** A commit that stays, with the lines that fold into it. */
export interface RebaseRun {
    target: RebaseLine
    folded: RebaseCommitLine[]
    // Dropped commits listed after the target and before the next one.
    droppedHashes: string[]
}

/** The lines as runs. Needs a list without a `rebaseLineProblem`. */
export function groupRebaseLines(lines: readonly RebaseLine[]): {
    leadingDroppedHashes: string[]
    runs: RebaseRun[]
} {
    const leadingDroppedHashes: string[] = []
    const runs: RebaseRun[] = []
    for (const line of lines) {
        const run = runs.at(-1)
        if (isDrop(line)) (run?.droppedHashes ?? leadingDroppedHashes).push(line.commitHash)
        else if (isFold(line)) run!.folded.push(line)
        else runs.push({ target: line, folded: [], droppedHashes: [] })
    }
    return { leadingDroppedHashes, runs }
}

const AUTOSQUASH_PREFIX = /^(fixup|squash|amend)! /

// Git leaves the "squash! …" line out of the message it makes.
export function withoutAutosquashLine(message: CommitMessage): CommitMessage {
    return AUTOSQUASH_PREFIX.test(message.summary) ? splitCommitMessage(message.description) : message
}

/**
 * The new message of a run's commit, or null when the commit keeps the one it has. `messageOf` reads a commit's
 * present message.
 */
export function rebaseRunMessage(
    { target, folded }: Pick<RebaseRun, 'target' | 'folded'>,
    messageOf: (commitHash: string) => CommitMessage
): CommitMessage | null {
    if (target.kind === 'commit' && target.message !== null) return target.message
    const squashed = folded.filter((line) => line.action === 'squash')
    if (squashed.length === 0) return null
    return squashed.reduce(
        (message, line) => squashedMessage(message, withoutAutosquashLine(messageOf(line.commitHash))),
        messageOf(target.commitHash)
    )
}

/** The message an `amend!` commit gives its target. */
export function textAfterFirstLine({ summary, description }: CommitMessage): CommitMessage {
    const rest = [summary.split('\n').slice(1).join('\n'), description]
        .filter((part) => part.trim() !== '')
        .join('\n\n')
    return splitCommitMessage(rest)
}

interface PlacedRow {
    hash: string
    message: CommitMessage
    isMerge: boolean
}

// git matches the subject, then a commit's hash, then the start of a subject.
function findTarget(rows: readonly PlacedRow[], wanted: string): PlacedRow | undefined {
    const subjectOf = (row: PlacedRow): string => row.message.summary.replaceAll('\n', ' ')
    return (
        rows.find((row) => subjectOf(row) === wanted) ??
        (/^[0-9a-f]{4,}$/.test(wanted) ? rows.find((row) => row.hash.startsWith(wanted)) : undefined) ??
        rows.find((row) => subjectOf(row).startsWith(wanted))
    )
}

/**
 * The starting list for `rows`, oldest first, with each fixup!, squash! and amend! commit moved onto its target, as
 * `git rebase --autosquash` does. A commit whose target isn't an earlier row before the same merge stays where it is.
 */
export function placeFixups(rows: readonly PlacedRow[]): RebaseLine[] {
    // Each target's lines, in list order. A merge ends the stretch that targets are looked for in.
    const lines: RebaseLine[] = []
    let stretch: { row: PlacedRow; line: RebaseCommitLine; folded: RebaseCommitLine[] }[] = []

    function endStretch(): void {
        for (const { line, folded } of stretch) lines.push(line, ...folded)
        stretch = []
    }

    for (const row of rows) {
        if (row.isMerge) {
            endStretch()
            lines.push({ kind: 'merge', commitHash: row.hash })
            continue
        }
        const line: RebaseCommitLine = { kind: 'commit', action: 'pick', commitHash: row.hash, message: null }
        let wanted = row.message.summary.replaceAll('\n', ' ')
        const prefix = AUTOSQUASH_PREFIX.exec(wanted)?.[1]
        while (AUTOSQUASH_PREFIX.test(wanted)) wanted = wanted.replace(AUTOSQUASH_PREFIX, '')
        const target =
            prefix === undefined || wanted === ''
                ? undefined
                : findTarget(
                      stretch.map((entry) => entry.row),
                      wanted
                  )
        const entry = stretch.find((candidate) => candidate.row === target)
        if (entry === undefined) {
            stretch.push({ row, line, folded: [] })
            continue
        }
        line.action = prefix === 'squash' ? 'squash' : 'fixup'
        entry.folded.push(line)
        if (prefix === 'amend') entry.line.message = textAfterFirstLine(row.message)
        else if (prefix === 'squash' && entry.line.message !== null) {
            entry.line.message = squashedMessage(entry.line.message, withoutAutosquashLine(row.message))
        }
    }
    endStretch()
    return lines
}
