// git's rebase makes a merge again from its parents alone, so changes someone made by hand in the merge commit are lost.
// A commit holding just those changes, folded into the new merge, brings them back.
import { readEntries, readMergeBases } from './history-replay'
import { conflictPath, mergeCommits } from './merge-trees'
import type { RawCommit } from './raw-commit'
import type { TodoLine } from './rebase-todo'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { writeTrees, type PendingTree } from './tree-changes'
import { importCommits } from './write-commits'

const MERGES_AT_A_TIME = 16

/**
 * For each merge with changes beyond what merging its parents gives, a commit of those changes, by the merge's hash.
 * Octopus merges and merges of unrelated histories have none. Conflicted files are left out, because git stops at the
 * merge for them. The files in `settledConflicts` no longer conflict there, so they are kept, and git stops when it
 * applies the commit.
 * A merge in `neededEmpty` gets a commit even with no changes.
 */
export async function writeHandChanges(
    repository: GitRepository,
    commits: Iterable<RawCommit>,
    settledConflicts: ReadonlyMap<string, ReadonlySet<string>> = new Map(),
    neededEmpty: ReadonlySet<string> = new Set()
): Promise<Map<string, string>> {
    // The tree the merge's parents give by themselves, with the conflicted files as the merge has them.
    async function readBase(merge: RawCommit): Promise<{ merge: RawCommit; base: PendingTree } | null> {
        const [first, second] = merge.parentHashes
        if ((await readMergeBases(repository, first, second)).length === 0) return null
        const automatic = await mergeCommits(repository, first, second)
        const settled = settledConflicts.get(merge.hash)
        const conflictedPaths = [...new Set(automatic.conflicts.map(conflictPath))].filter(
            (path) => !settled?.has(path)
        )
        const changes =
            conflictedPaths.length === 0
                ? undefined
                : await readEntries(repository, merge.hash, conflictedPaths)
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
