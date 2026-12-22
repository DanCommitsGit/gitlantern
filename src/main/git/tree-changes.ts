import { readRawCommits } from './raw-commit'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { importCommits, type TreeEntry } from './write-commits'

export interface PathChange {
    status: string
    // What the path holds afterwards.
    entry: TreeEntry
}

/** The paths that differ between two trees, each as the latin1 reading of the path's bytes. */
export type TreeChanges = ReadonlyMap<string, PathChange>

/** A tree as `changes` on top of the tree `base`. `writtenHash` is set once git has the tree. */
export interface PendingTree {
    base: string
    changes?: TreeChanges
    writtenHash?: string
}

// Reads `diff-tree -r -z` output. With --stdin, each commit's changes follow its hash.
export function parseChanges(output: Buffer): Map<string, Map<string, PathChange>> {
    const fields = output.toString('latin1').split('\0')
    const changesByCommit = new Map<string, Map<string, PathChange>>()
    let changes = new Map<string, PathChange>()
    changesByCommit.set('', changes)
    for (let i = 0; i < fields.length; i += 1) {
        const field = fields[i]
        if (field === '') continue
        if (!field.startsWith(':')) {
            changes = new Map()
            changesByCommit.set(field.split(' ')[0], changes)
            continue
        }
        const [, mode, , hash, status] = field.slice(1).split(' ')
        changes.set(fields[(i += 1)], { status, entry: status === 'D' ? null : { mode, hash } })
    }
    return changesByCommit
}

async function runDiffTree(
    repository: GitRepository,
    diffArguments: string[],
    stdin?: string
): Promise<Map<string, Map<string, PathChange>>> {
    const result = await runGit({
        ...repository,
        gitArguments: ['diff-tree', '-r', '-z', '--no-renames', ...diffArguments],
        stdin
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return parseChanges(result.stdout)
}

/** What differs from the tree or commit `from` to `to`. */
export async function readTreeChanges(
    repository: GitRepository,
    from: string,
    to: string
): Promise<TreeChanges> {
    return (await runDiffTree(repository, ['--end-of-options', from, to])).get('')!
}

/** What each of `commits` changed compared with its first parent, read with one command. */
export async function readCommitChanges(
    repository: GitRepository,
    commits: { hash: string; parentHashes: string[] }[]
): Promise<(commitHash: string) => TreeChanges> {
    const lines = commits.map((commit) => `${commit.hash} ${commit.parentHashes[0]}\n`).join('')
    const changesByCommit = await runDiffTree(repository, ['--stdin'], lines)
    return (commitHash) => changesByCommit.get(commitHash) ?? new Map()
}

// The committer of commits that only carry a tree and that no ref ever points to.
const THROWAWAY_PERSON = 'GitLantern <gitlantern@localhost> 0 +0000'

/**
 * Makes commits that no ref points to, one for each tree, with `parents` as indexes into the same list. Returns their
 * hashes.
 */
export async function writeThrowawayCommits(
    repository: GitRepository,
    commits: { tree: PendingTree; parents: number[] }[],
    hashLength: number
): Promise<string[]> {
    return importCommits(
        repository,
        commits.map(({ tree, parents }) => ({
            tree: tree.writtenHash ?? tree.base,
            changes: tree.writtenHash === undefined ? entriesOf(tree.changes) : undefined,
            parents,
            author: Buffer.from(THROWAWAY_PERSON),
            encoding: null,
            message: Buffer.from('tree')
        })),
        THROWAWAY_PERSON,
        hashLength
    )
}

function entriesOf(changes: TreeChanges | undefined): Map<string, TreeEntry> | undefined {
    return changes && new Map([...changes].map(([path, change]) => [path, change.entry]))
}

/** The hash of each tree, writing the ones git doesn't have yet. */
export async function writeTrees(
    repository: GitRepository,
    trees: PendingTree[],
    hashLength: number
): Promise<string[]> {
    for (const tree of trees) if (tree.changes === undefined) tree.writtenHash = tree.base
    const unwritten = [...new Set(trees.filter((tree) => tree.writtenHash === undefined))]
    if (unwritten.length > 0) {
        const commitHashes = await writeThrowawayCommits(
            repository,
            unwritten.map((tree) => ({ tree, parents: [] })),
            hashLength
        )
        const commits = await readRawCommits(repository, commitHashes)
        unwritten.forEach((tree, index) => (tree.writtenHash = commits[index].tree))
    }
    return trees.map((tree) => tree.writtenHash!)
}

export async function readEmptyTree(repository: GitRepository): Promise<string> {
    return (await readGitOutput(repository, ['hash-object', '-t', 'tree', '--stdin'])).trim()
}

// "a/b/c" gives "a" and "a/b".
function foldersOf(path: string): string[] {
    const parts = path.split('/')
    return parts.slice(1).map((_, index) => parts.slice(0, index + 1).join('/'))
}

/**
 * Whether a commit that changed `commitChanges` can be put on a parent that differs by `parentChanges` just by taking
 * the paths in `parentChanges` from the new parent. False when a three-way merge could give something else: the same path, a
 * folder where the other side has a file, or a file that one side adds to a folder git may see the other as renaming.
 */
export function canTakeParentPaths(commitChanges: TreeChanges, parentChanges: TreeChanges): boolean {
    const parentPaths = [...parentChanges.keys()]
    if (parentPaths.some((path) => foldersOf(path).some((folder) => parentChanges.has(folder)))) return false

    const parentFolders = new Set(parentPaths.flatMap(foldersOf))
    const foldersWithStatus = (status: string): string[] =>
        [...parentChanges]
            .filter(([, change]) => change.status === status)
            .flatMap(([path]) => foldersOf(path))
    const addedFolders = new Set(foldersWithStatus('A'))
    const addedOrLackedFolders = new Set([...addedFolders, ...foldersWithStatus('D')])
    return [...commitChanges].every(([path, change]) => {
        const folders = foldersOf(path)
        if (parentChanges.has(path) || parentFolders.has(path)) return false
        if (folders.some((folder) => parentChanges.has(folder))) return false
        if (change.status === 'A') return !folders.some((folder) => addedOrLackedFolders.has(folder))
        // The commit may move a whole folder, taking along the files the new parent adds there.
        return change.status !== 'D' || !folders.some((folder) => addedFolders.has(folder))
    })
}
