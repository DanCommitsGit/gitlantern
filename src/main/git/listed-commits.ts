import { hasCommands } from '../../shared/rebase-command'
import {
    isDrop,
    isFold,
    rebaseLineProblem,
    type RebaseLine,
    type RebaseRequest
} from '../../shared/rebase-list'
import { readListedRange, type ListedRange } from './listed-range'
import { readStop } from './operation'
import type { RawCommit } from './raw-commit'
import { requireSamePlace } from './rebase-place'
import { readGitOutput, type GitRepository } from './run-git'

/** What a rebase list covers in the repository as it is now. */
export type ListedCommits = Pick<ListedRange, 'commits' | 'sideHashes' | 'leftOut' | 'mergedFromOnto'>

// Each row with the number of merges before it.
function stretchesOf(
    rows: readonly { hash: string; isMerge: boolean }[]
): Map<string, { stretch: number; isMerge: boolean }> {
    let stretch = 0
    return new Map(
        rows.map(({ hash, isMerge }) => [hash, { stretch: isMerge ? stretch++ : stretch, isMerge }])
    )
}

function requireSameRows(lines: RebaseLine[], rows: RawCommit[]): void {
    const listed = stretchesOf(rows.map((row) => ({ hash: row.hash, isMerge: row.parentHashes.length > 1 })))
    const requested = stretchesOf(
        lines.map((line) => ({ hash: line.commitHash, isMerge: line.kind === 'merge' }))
    )
    const isSame =
        lines.length === rows.length &&
        requested.size === rows.length &&
        [...requested].every(([hash, { stretch, isMerge }]) => {
            const row = listed.get(hash)
            return row?.stretch === stretch && row.isMerge === isMerge
        })
    if (!isSame) throw new Error("The list doesn't match the commits of the current branch")
}

// Whether the lines would make the branch as it is: each commit on the one before it, ending at HEAD.
function isUnchanged(
    lines: RebaseLine[],
    commits: Map<string, RawCommit>,
    startHash: string | null,
    headHash: string
): boolean {
    let tip = startHash
    for (const line of lines) {
        if (line.kind === 'commit' && (line.action !== 'pick' || line.message !== null)) return false
        if ((commits.get(line.commitHash)!.parentHashes[0] ?? null) !== tip) return false
        tip = line.commitHash
    }
    return tip === headHash
}

// git asks for no message where it stops to edit, so one given there would be lost.
function requireNoEditedMessage(lines: RebaseLine[]): void {
    const hasOne = lines.some((line, index) => {
        if (line.kind !== 'commit' || line.action !== 'edit' || line.message === null) return false
        const next = lines.slice(index + 1).find((later) => !isDrop(later))
        return next?.kind !== 'commit' || (next.action !== 'squash' && next.action !== 'fixup')
    })
    if (hasOne) throw new Error("A commit set to Edit can't get a new message in the list")
}

/** The commits the request's list covers. Throws unless the list can be run on the repository as it is now. */
export async function readListedCommits(
    repository: GitRepository,
    { headHash, baseHash, lines, onto, keepsMerges, commands }: RebaseRequest
): Promise<ListedCommits> {
    const { isStopped, hasConflicts } = await readStop(repository)
    if (hasConflicts) throw new Error('Resolve the conflicts first')
    if (isStopped) throw new Error('Finish or abort the stopped git command first')
    if ((await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim() !== headHash) {
        throw new Error('The current branch moved. Press Cancel, then start the interactive rebase again.')
    }
    if (onto !== null) await requireSamePlace(repository, onto)

    const range = await readListedRange(repository, {
        headHash,
        baseHash,
        ontoHash: onto?.commitHash ?? null,
        oldestHash: onto?.oldestHash ?? null,
        keepsMerges
    })
    const { commits, rows, sideHashes, leftOut, mergedFromOnto } = range
    if ((onto === null && rows.length === 0) || range.baseHash !== baseHash) {
        throw new Error("The list doesn't match the commits of the current branch")
    }
    // A merge of commits the `onto` place has is in the list only when someone changed something in it by hand.
    const inLines = new Set(lines.map((line) => line.commitHash))
    for (const { hash } of rows) {
        if (mergedFromOnto.has(hash) && !inLines.has(hash)) leftOut.set(hash, 'merge')
    }

    const made = rows.filter((row) => !leftOut.has(row.hash))
    requireSameRows(lines, made)
    const startHash = onto?.commitHash ?? baseHash
    if (rebaseLineProblem(lines, startHash) !== null) throw new Error("A rebase can't start from this list")
    // A list that only adds a command can still run.
    if (!hasCommands(commands) && isUnchanged(lines, commits, startHash, headHash)) {
        throw new Error('Nothing in the list changed')
    }
    requireNoEditedMessage(lines)

    return { commits, sideHashes, leftOut, mergedFromOnto }
}

/**
 * The commits of merged branches that have to be made before a merge of `parentHashes`, leaving out those in `done`,
 * parents before children.
 */
export function sideCommitsFor(
    { commits, sideHashes }: ListedCommits,
    parentHashes: string[],
    done: { has(hash: string): boolean }
): RawCommit[] {
    const sides = new Set(sideHashes)
    const needed = new Set<string>()
    const waiting = [...parentHashes]
    while (waiting.length > 0) {
        const hash = waiting.pop()!
        if (!sides.has(hash) || done.has(hash) || needed.has(hash)) continue
        needed.add(hash)
        waiting.push(...commits.get(hash)!.parentHashes)
    }
    return sideHashes.filter((hash) => needed.has(hash)).map((hash) => commits.get(hash)!)
}

/** The listed merges that git might make again. */
export function mergesThatCanChange(
    listed: ListedCommits,
    request: Pick<RebaseRequest, 'baseHash' | 'lines' | 'onto'>
): RawCommit[] {
    const stays = unchangedCommits(listed, request)
    return [...listed.commits.values()].filter(
        (commit) => commit.parentHashes.length > 1 && !stays.has(commit.hash)
    )
}

/** The listed rows that git skips because they merge commits the `onto` place has. */
export function rowsSkippedOnto(
    listed: ListedCommits,
    request: Pick<RebaseRequest, 'baseHash' | 'lines' | 'onto'>
): string[] {
    const sides = new Set(listed.sideHashes)
    const stays = unchangedCommits(listed, request)
    // A merge on a commit that stays is kept as it is.
    return [...listed.mergedFromOnto].filter((hash) => {
        const [firstParentHash] = listed.commits.get(hash)!.parentHashes
        return !sides.has(hash) && firstParentHash !== request.onto!.commitHash && !stays.has(firstParentHash)
    })
}

// The commits git keeps as they are: the oldest lines that change nothing, with everything merged into them.
function unchangedCommits(
    { commits }: ListedCommits,
    { baseHash, lines, onto }: Pick<RebaseRequest, 'baseHash' | 'lines' | 'onto'>
): Set<string> {
    let tip = onto?.commitHash ?? baseHash
    for (const [index, line] of lines.entries()) {
        const next = lines[index + 1]
        const staysAsItIs =
            (line.kind === 'merge' || (line.action === 'pick' && line.message === null)) &&
            (next === undefined || !isFold(next)) &&
            (commits.get(line.commitHash)!.parentHashes[0] ?? null) === tip
        if (!staysAsItIs) break
        tip = line.commitHash
    }
    const stays = new Set<string>()
    const waiting = tip === null ? [] : [tip]
    while (waiting.length > 0) {
        const hash = waiting.pop()!
        if (stays.has(hash) || !commits.has(hash)) continue
        stays.add(hash)
        waiting.push(...commits.get(hash)!.parentHashes)
    }
    return stays
}
