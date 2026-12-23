import {
    isDrop,
    isFold,
    rebaseLineProblem,
    type RebaseLine,
    type RebaseRequest
} from '../../shared/rebase-list'
import { readStop } from './operation'
import { readRawCommits, type RawCommit } from './raw-commit'
import { readGitOutput, type GitRepository } from './run-git'

/** What a rebase list covers in the repository as it is now. */
export interface ListedCommits {
    // The rows and the commits that came in through a merge, parents before children.
    commits: Map<string, RawCommit>
    // The commits that came in through a merge, parents before children.
    sideHashes: string[]
}

// The rows from HEAD back to the base along first parents, oldest first.
function firstParentRows(commits: Map<string, RawCommit>, headHash: string): RawCommit[] {
    const rows: RawCommit[] = []
    for (let row = commits.get(headHash); row !== undefined; row = commits.get(row.parentHashes[0])) {
        rows.push(row)
    }
    return rows.reverse()
}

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

function isUnchanged(lines: RebaseLine[], rows: RawCommit[]): boolean {
    return lines.every(
        (line, index) =>
            line.commitHash === rows[index].hash &&
            (line.kind === 'merge' || (line.action === 'pick' && line.message === null))
    )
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
    { headHash, baseHash, lines }: RebaseRequest
): Promise<ListedCommits> {
    const { isStopped, hasConflicts } = await readStop(repository)
    if (hasConflicts) throw new Error('Resolve the conflicts first')
    if (isStopped) throw new Error('Finish or abort the stopped git command first')
    if ((await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim() !== headHash) {
        throw new Error('The current branch moved. Press Cancel, then start the interactive rebase again.')
    }

    const hashes = (
        await readGitOutput(repository, [
            'rev-list',
            '--topo-order',
            '--reverse',
            '--end-of-options',
            baseHash === null ? headHash : `${baseHash}..${headHash}`
        ])
    )
        .split('\n')
        .filter((hash) => hash !== '')
    const commits = new Map((await readRawCommits(repository, hashes)).map((commit) => [commit.hash, commit]))
    const rows = firstParentRows(commits, headHash)
    if (rows.length === 0 || (rows[0].parentHashes[0] ?? null) !== baseHash) {
        throw new Error("The list doesn't match the commits of the current branch")
    }
    requireSameRows(lines, rows)
    if (rebaseLineProblem(lines, baseHash) !== null) throw new Error("A rebase can't start from this list")
    if (isUnchanged(lines, rows)) throw new Error('Nothing in the list changed')
    requireNoEditedMessage(lines)

    const rowHashes = new Set(rows.map((row) => row.hash))
    return { commits, sideHashes: hashes.filter((hash) => !rowHashes.has(hash)) }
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

/**
 * The listed merges that git might make again. The oldest lines that keep their place, action and message stay as they
 * are, with everything merged into them.
 */
export function mergesThatCanChange(
    { commits }: ListedCommits,
    { baseHash, lines }: Pick<RebaseRequest, 'baseHash' | 'lines'>
): RawCommit[] {
    let tip = baseHash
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
    return [...commits.values()].filter((commit) => commit.parentHashes.length > 1 && !stays.has(commit.hash))
}
