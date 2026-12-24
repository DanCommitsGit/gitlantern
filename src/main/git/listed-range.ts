import { readGitSwitch } from './git-switch'
import { readMergeBases } from './history-replay'
import { isAncestor } from './is-ancestor'
import { readRawCommits, type RawCommit } from './raw-commit'
import { readGitOutput, runGit, type GitRepository } from './run-git'

export type LeftOut = 'merge' | 'already-there'

/** The commits between a base, or the commit being rebased onto, and HEAD, and what a list makes of each. */
export interface ListedRange {
    // Parents before children.
    commits: Map<string, RawCommit>
    // The list's rows, oldest first, including those left out.
    rows: RawCommit[]
    // The commits that came in through a merge, parents before children.
    sideHashes: string[]
    // The merges and merged commits that aren't made again.
    leftOut: Map<string, LeftOut>
    // Rows and side commits that the `onto` place has a copy of.
    copies: Set<string>
    // Merges whose other parents the `onto` place already has. git skips one unless someone changed it by hand.
    mergedFromOnto: Set<string>
    // What the range starts on. null when it starts at the first commit.
    baseHash: string | null
    // The commits older than the range that the `onto` place doesn't have.
    leftOffCount: number
}

/** What `rebase.rebaseMerges` says, which can also name what to do with cousins. */
export async function readKeepsMergesSetting(repository: GitRepository): Promise<boolean> {
    const { stdout } = await runGit({
        ...repository,
        gitArguments: ['config', '--get', 'rebase.rebaseMerges']
    })
    if (stdout.toString().trim().endsWith('rebase-cousins')) return true
    return readGitSwitch(repository, 'rebase.rebaseMerges', false)
}

// The rows from HEAD back along first parents, oldest first.
function firstParentRows(commits: Map<string, RawCommit>, headHash: string): RawCommit[] {
    const rows: RawCommit[] = []
    for (let row = commits.get(headHash); row !== undefined; row = commits.get(row.parentHashes[0])) {
        rows.push(row)
    }
    return rows.reverse()
}

// git leaves out a commit whose change the `onto` place has, unless the commit was empty to begin with.
async function readCopies(
    repository: GitRepository,
    commits: Map<string, RawCommit>,
    marked: string[]
): Promise<string[]> {
    const parentHashes = marked.map((hash) => commits.get(hash)!.parentHashes[0])
    const outside = parentHashes.filter((hash) => hash !== undefined && !commits.has(hash))
    const trees = new Map(
        [...(await readRawCommits(repository, outside)), ...commits.values()].map((commit) => [
            commit.hash,
            commit.tree
        ])
    )
    // A commit with no parent is never empty here, as the `onto` place can't have an empty copy of it.
    return marked.filter((hash, index) => commits.get(hash)!.tree !== trees.get(parentHashes[index]))
}

// The base of a list whose oldest row is `oldestHash`, and how many commits the list leaves off. null when it leaves off
// none.
async function readLimit(
    repository: GitRepository,
    ontoHash: string,
    oldestHash: string
): Promise<{ baseHash: string; leftOffCount: number } | null> {
    const [oldest] = await readRawCommits(repository, [oldestHash])
    const baseHash = oldest.parentHashes[0]
    if (baseHash === undefined) return null
    const range = ['--end-of-options', baseHash, `^${ontoHash}`]
    const output = await readGitOutput(repository, ['rev-list', '--count', ...range])
    const leftOffCount = Number(output)
    return leftOffCount === 0 ? null : { baseHash, leftOffCount }
}

/**
 * Reads the range up to `headHash`. With `ontoHash`, the range is what that commit doesn't have, limited to `oldestHash`
 * and newer when older commits are left off, and merges are left out when `keepsMerges` is false. Commits that
 * `ontoHash` has a copy of are in `copies`. Without `ontoHash`, the range starts at `baseHash`.
 */
export async function readListedRange(
    repository: GitRepository,
    {
        headHash,
        baseHash,
        ontoHash,
        oldestHash,
        keepsMerges
    }: {
        headHash: string
        baseHash: string | null
        ontoHash: string | null
        oldestHash: string | null
        keepsMerges: boolean
    }
): Promise<ListedRange> {
    const limit =
        ontoHash === null || oldestHash === null ? null : await readLimit(repository, ontoHash, oldestHash)
    const readRevList = async (revisions: string[]): Promise<string[]> => {
        const output = await readGitOutput(repository, [
            'rev-list',
            '--topo-order',
            '--reverse',
            ...revisions
        ])
        return output.split('\n').filter((line) => line !== '')
    }
    // --cherry-mark puts "=" or "+" before each hash.
    const compared =
        ontoHash === null
            ? []
            : await readRevList([
                  '--cherry-mark',
                  '--right-only',
                  '--end-of-options',
                  `${ontoHash}...${headHash}`
              ])
    let hashes = compared.map((line) => line.slice(1))
    if (limit !== null) {
        hashes = await readRevList(['--end-of-options', headHash, `^${ontoHash}`, `^${limit.baseHash}`])
    } else if (ontoHash === null) {
        hashes = await readRevList([
            '--end-of-options',
            baseHash === null ? headHash : `${baseHash}..${headHash}`
        ])
    }
    const commits = new Map((await readRawCommits(repository, hashes)).map((commit) => [commit.hash, commit]))
    const rows = keepsMerges ? firstParentRows(commits, headHash) : [...commits.values()]
    const rowHashes = new Set(rows.map((row) => row.hash))

    const leftOut = new Map<string, LeftOut>()
    const copies = new Set<string>()
    const mergedFromOnto = new Set<string>()
    if (ontoHash !== null) {
        // A limit leaves off commits of the comparison, and their marks with them.
        const marked = compared
            .filter((line) => line.startsWith('='))
            .map((line) => line.slice(1))
            .filter((hash) => (commits.get(hash)?.parentHashes.length ?? 2) < 2)
        for (const hash of await readCopies(repository, commits, marked)) {
            copies.add(hash)
            // A row is a line of the list, which says whether to drop it. A merged commit has no line.
            if (!rowHashes.has(hash)) leftOut.set(hash, 'already-there')
        }
        for (const { hash, parentHashes } of commits.values()) {
            if (parentHashes.length < 2) continue
            if (!keepsMerges) leftOut.set(hash, 'merge')
            const others = parentHashes.slice(1)
            if (others.some((parent) => commits.has(parent))) continue
            // Without a limit, a parent outside the range is one the place has.
            const isOnOnto =
                limit === null ||
                (await Promise.all(others.map((parent) => isAncestor(repository, parent, ontoHash)))).every(
                    Boolean
                )
            if (isOnOnto) mergedFromOnto.add(hash)
        }
    }

    const oldestParent = rows.length === 0 ? headHash : (rows[0].parentHashes[0] ?? null)
    return {
        commits,
        rows,
        sideHashes: hashes.filter((hash) => !rowHashes.has(hash)),
        leftOut,
        copies,
        mergedFromOnto,
        baseHash: limit?.baseHash ?? oldestParent,
        leftOffCount: limit?.leftOffCount ?? 0
    }
}

/**
 * The commits that count as being where the rows go, so that what forks from them moves there too: the merge bases. When
 * older commits are left off, what the oldest row is on counts, and the merge bases older than that don't.
 */
export async function readMovedHashes(
    repository: GitRepository,
    {
        onto,
        baseHash
    }: { onto: { commitHash: string; oldestHash: string | null } | null; baseHash: string | null },
    headHash: string
): Promise<string[]> {
    if (onto === null) return []
    const mergeBases = await readMergeBases(repository, onto.commitHash, headHash)
    if (onto.oldestHash === null || baseHash === null) return mergeBases
    const isOlder = await Promise.all(mergeBases.map((hash) => isAncestor(repository, hash, baseHash)))
    return [baseHash, ...mergeBases.filter((_hash, index) => !isOlder[index])]
}

/**
 * The commit a branch at `tipHash` moves with, or null when the branch stays where it is. A branch at a left-out commit
 * stays, except that git moves one at a merge it lists and then skips.
 */
export function movesWith(
    { commits, leftOut }: Pick<ListedRange, 'commits' | 'leftOut'>,
    keepsMerges: boolean,
    tipHash: string
): string | null {
    let hash = tipHash
    while (keepsMerges && leftOut.get(hash) === 'merge') hash = commits.get(hash)!.parentHashes[0]
    return commits.has(hash) && !leftOut.has(hash) ? hash : null
}
