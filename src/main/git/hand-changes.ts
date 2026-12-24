// git's rebase makes a merge again from its parents alone, so changes someone made by hand in the merge commit are lost.
// A commit holding just those changes, folded into the new merge, brings them back.
import { readEntries, readMergeBases } from './history-replay'
import { conflictPath, mergeCommits } from './merge-trees'
import type { RawCommit } from './raw-commit'
import type { TodoLine } from './rebase-todo'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { writeTrees, type PendingTree } from './tree-changes'
import { importCommits, type TreeEntry } from './write-commits'

const MERGES_AT_A_TIME = 16

/**
 * For each merge with changes beyond what merging its parents gives, a commit of those changes, by the merge's hash.
 * Octopus merges and merges of unrelated histories have none. A file that conflicted in the merge is left out when
 * `leavesOutConflict` says so, which suits a file git stops at the merge for. With a conflicted file that is kept, git
 * stops when it applies the commit of hand changes, unless the new merge gives the same result.
 * A merge in `neededEmpty` gets a commit even with no changes.
 */
export async function writeHandChanges(
    repository: GitRepository,
    commits: Iterable<RawCommit>,
    // `path` is the latin1 reading of the file's path, as `conflictPath` gives it.
    leavesOutConflict: (merge: RawCommit, path: string) => boolean,
    neededEmpty: ReadonlySet<string> = new Set()
): Promise<Map<string, string>> {
    const writtenBlobs = new Map<string, Promise<string>>()
    function writeBlob(contents: string): Promise<string> {
        let written = writtenBlobs.get(contents)
        if (written === undefined) {
            written = runGit({
                ...repository,
                gitArguments: ['hash-object', '-w', '--stdin'],
                stdin: contents
            }).then((result) => {
                if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
                return result.stdout.toString().trim()
            })
            writtenBlobs.set(contents, written)
        }
        return written
    }

    // An entry unlike `resolved` and unlike any likely new result, so that git stops unless the new result is `resolved`.
    async function standInFor(merge: RawCommit, resolved: TreeEntry | null): Promise<TreeEntry> {
        // git compares a submodule only by hash, and no submodule is at the merge's own.
        if (resolved?.mode === '160000') return { mode: resolved.mode, hash: merge.hash }
        const emptyBlob = await writeBlob('')
        const hash = resolved?.hash === emptyBlob ? await writeBlob('stand-in\n') : emptyBlob
        return { mode: resolved?.mode ?? '100644', hash }
    }

    // The tree the merge's parents give by themselves, with the left-out files as the merge has them.
    async function readBase(merge: RawCommit): Promise<{ merge: RawCommit; base: PendingTree } | null> {
        const [first, second] = merge.parentHashes
        if ((await readMergeBases(repository, first, second)).length === 0) return null
        const automatic = await mergeCommits(repository, first, second)
        const conflictedPaths = [...new Set(automatic.conflicts.map(conflictPath))]
        if (conflictedPaths.length === 0) return { merge, base: { base: automatic.tree } }
        const changes = await readEntries(repository, merge.hash, conflictedPaths)
        const keptPaths = conflictedPaths.filter((path) => !leavesOutConflict(merge, path))
        if (keptPaths.length > 0) {
            const automaticEntries = await readEntries(repository, automatic.tree, keptPaths)
            for (const path of keptPaths) {
                const resolved = changes.get(path)!.entry
                const unresolved = automaticEntries.get(path)!.entry
                const isSame = resolved?.hash === unresolved?.hash && resolved?.mode === unresolved?.mode
                // A stand-in at a folder's path would replace the whole folder.
                if (isSame && resolved?.mode !== '040000') {
                    changes.set(path, { status: 'M', entry: await standInFor(merge, resolved) })
                } else changes.delete(path)
            }
        }
        return { merge, base: { base: automatic.tree, changes } }
    }

    const merges = [...commits].filter((commit) => commit.parentHashes.length === 2)
    const found: { merge: RawCommit; base: PendingTree }[] = []
    for (let start = 0; start < merges.length; start += MERGES_AT_A_TIME) {
        const bases = await Promise.all(merges.slice(start, start + MERGES_AT_A_TIME).map(readBase))
        found.push(...bases.filter((base) => base !== null))
    }
    if (found.length === 0) return new Map()

    const hashLength = found[0].merge.hash.length
    const baseTrees = await writeTrees(
        repository,
        found.map(({ base }) => base),
        hashLength
    )
    const changed = found
        .map(({ merge }, index) => ({ merge, baseTree: baseTrees[index] }))
        .filter(({ merge, baseTree }) => baseTree !== merge.tree || neededEmpty.has(merge.hash))
    if (changed.length === 0) return new Map()

    const committer = (await readGitOutput(repository, ['var', 'GIT_COMMITTER_IDENT'])).trim()
    // Unsigned, because they are only input for git's rebase.
    const hashes = await importCommits(
        repository,
        changed.flatMap(({ merge, baseTree }, index) => {
            const { author, encoding, message } = merge
            return [
                { tree: baseTree, parents: [merge.parentHashes[0]], author, encoding, message },
                { tree: merge.tree, parents: [index * 2], author, encoding, message }
            ]
        }),
        committer,
        hashLength
    )
    return new Map(changed.map(({ merge }, index) => [merge.hash, hashes[index * 2 + 1]]))
}

/** Maps the hash on each line of a rebase's list that brings back a merge's hand changes to the merge's hash. */
export async function readHandChangeLines(
    repository: GitRepository,
    lines: TodoLine[]
): Promise<Map<string, string>> {
    const commitLines = lines.filter((line) => line.command !== 'drop')
    const pairs = commitLines.flatMap(({ command, commitHash }, index) => {
        const before = commitLines[index - 1]
        if (before?.command !== 'merge' || before.commitHash === null || commitHash === null) return []
        if (command !== 'fixup' && command !== 'pick' && command !== 'reword') return []
        return [{ mergeHash: before.commitHash, commitHash }]
    })
    if (pairs.length === 0) return new Map()
    const result = await runGit({
        ...repository,
        gitArguments: ['log', '--no-walk', '--stdin', '--no-show-signature', '--format=%H%x00%T%x00%B%x00'],
        stdin: pairs.map(({ mergeHash, commitHash }) => `${mergeHash}\n${commitHash}\n`).join('')
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    // Each commit comes out once, as its hash, then its tree and message.
    const fields = result.stdout.toString().split('\0')
    const commits: [hash: string, content: string][] = []
    for (let i = 0; i + 2 < fields.length; i += 3) {
        commits.push([fields[i].trimStart(), `${fields[i + 1]}\0${fields[i + 2]}`])
    }
    // A list git wrote can have short hashes.
    const contentOf = (shortHash: string): string | undefined =>
        commits.find(([hash]) => hash.startsWith(shortHash))?.[1]
    // The commit of hand changes has the merge's tree and message, which no other commit in the list would.
    return new Map(
        pairs
            .filter(({ mergeHash, commitHash }) => contentOf(mergeHash) === contentOf(commitHash))
            .map(({ mergeHash, commitHash }) => [commitHash, mergeHash])
    )
}
