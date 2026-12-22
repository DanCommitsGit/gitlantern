import { isAncestor } from './is-ancestor'
import { conflictPath, type TreeMerge } from './merge-trees'
import { readRawCommits, type RawCommit } from './raw-commit'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import {
    canTakeParentPaths,
    readCommitChanges,
    readEmptyTree,
    writeTrees,
    type PathChange,
    type PendingTree,
    type TreeChanges
} from './tree-changes'
import { TreeMerger } from './tree-merger'
import { writeCommits } from './write-commits'

// An existing commit's hash, or the index of a commit still to be written; null for no commit.
type NewParent = string | number | null

// Where an old commit ends up.
interface Rewritten {
    parent: NewParent
    tree: PendingTree
    // From the old commit's tree to `tree`, once worked out.
    changes?: TreeChanges
}

interface PlannedCommit {
    oldCommit: RawCommit
    tree: PendingTree
    parents: (string | number)[]
}

export type DropPlan =
    | {
          kind: 'clean'
          commits: PlannedCommit[]
          // Old commits, each with what takes its place.
          places: Map<string, NewParent>
          headTree: PendingTree
          head: string | number
      }
    // `paths` is empty when git's rebase is needed and the files that would conflict can't be known.
    | { kind: 'conflicts'; paths: string[] }
    | { kind: 'no-commits' }

class NeedsRebase {
    constructor(readonly paths: string[] = []) {}
}

async function readMergeBases(repository: GitRepository, first: string, second: string): Promise<string[]> {
    // Exits with 1 when the commits share no history.
    const result = await runGit({ ...repository, gitArguments: ['merge-base', '--all', first, second] })
    return result.stdout
        .toString()
        .split('\n')
        .filter((hash) => hash !== '')
}

async function readEntries(
    repository: GitRepository,
    commitHash: string,
    paths: string[]
): Promise<Map<string, PathChange>> {
    const output = await readGitOutput(repository, [
        '--literal-pathspecs',
        'ls-tree',
        '-z',
        '--full-tree',
        commitHash,
        '--',
        ...paths.map((path) => Buffer.from(path, 'latin1').toString())
    ])
    const changes = new Map<string, PathChange>(paths.map((path) => [path, { status: 'D', entry: null }]))
    for (const line of Buffer.from(output).toString('latin1').split('\0')) {
        if (line === '') continue
        const [mode, , hash] = line.slice(0, line.indexOf('\t')).split(' ')
        changes.set(conflictPath(line), { status: 'M', entry: { mode, hash } })
    }
    return changes
}

class DropReplay {
    private readonly places = new Map<string, Rewritten>()
    readonly commits: PlannedCommit[] = []
    private readonly oldTrees = new Map<string, string>()

    constructor(
        private readonly repository: GitRepository,
        private readonly emptyTree: string,
        private readonly merger: TreeMerger,
        private readonly commitChanges: (commitHash: string) => TreeChanges
    ) {}

    remember(commit: { hash: string; tree: string }): void {
        this.oldTrees.set(commit.hash, commit.tree)
    }

    // Where a commit ends up, which is where it was when it isn't rebuilt.
    private async placeOf(commitHash: string): Promise<Rewritten> {
        const known = this.places.get(commitHash)
        if (known !== undefined) return known
        const tree = await this.oldTreeOf(commitHash)
        const unchanged = { parent: commitHash, tree: { base: tree }, changes: new Map() }
        this.places.set(commitHash, unchanged)
        return unchanged
    }

    private async oldTreeOf(commitHash: string): Promise<string> {
        const known = this.oldTrees.get(commitHash)
        if (known !== undefined) return known
        const [commit] = await readRawCommits(this.repository, [commitHash])
        this.remember(commit)
        return commit.tree
    }

    private async changesOf(commitHash: string): Promise<TreeChanges> {
        const place = await this.placeOf(commitHash)
        place.changes ??= await this.merger.readChanges(
            await this.oldTreeOf(commitHash),
            await this.merger.hash(place.tree)
        )
        return place.changes
    }

    async dropCommit(dropped: RawCommit): Promise<void> {
        const [parentHash] = dropped.parentHashes
        const tree = parentHash === undefined ? this.emptyTree : await this.oldTreeOf(parentHash)
        this.places.set(dropped.hash, { parent: parentHash ?? null, tree: { base: tree } })
    }

    private requireClean({ isClean, tree, conflicts }: TreeMerge): PendingTree {
        if (!isClean) throw new NeedsRebase([...new Set(conflicts.map(conflictPath))])
        return { base: tree }
    }

    // Puts a commit on `parents`, or leaves it out when nothing of it is left to commit.
    private async place(
        commit: RawCommit,
        tree: PendingTree,
        parents: Rewritten[],
        canLeaveOut: boolean
    ): Promise<void> {
        if (canLeaveOut && parents.length <= 1) {
            const parentTree = parents[0]?.tree ?? { base: this.emptyTree }
            if ((await this.merger.hash(tree)) === (await this.merger.hash(parentTree))) {
                this.places.set(commit.hash, { parent: parents[0]?.parent ?? null, tree: parentTree })
                return
            }
        }
        this.commits.push({
            oldCommit: commit,
            tree,
            parents: parents.map((parent) => parent.parent).filter((parent) => parent !== null)
        })
        this.places.set(commit.hash, { parent: this.commits.length - 1, tree })
    }

    async replayCommit(commit: RawCommit): Promise<void> {
        const [parentHash] = commit.parentHashes
        const parent = await this.placeOf(parentHash)
        const parents = parent.parent === null ? [] : [parent]
        const parentChanges = await this.changesOf(parentHash)
        const oldParentTree = await this.oldTreeOf(parentHash)

        if (canTakeParentPaths(this.commitChanges(commit.hash), parentChanges)) {
            const tree = { base: commit.tree, changes: parentChanges.size === 0 ? undefined : parentChanges }
            await this.place(commit, tree, parents, false)
            this.places.get(commit.hash)!.changes = parentChanges
            return
        }
        if (commit.tree === oldParentTree) {
            await this.place(commit, parent.tree, parents, false)
            return
        }
        const merge = await this.merger.merge({ base: oldParentTree }, parent.tree, { base: commit.tree })
        await this.place(commit, this.requireClean(merge), parents, true)
    }

    // Whether the new commit `ancestor` is in the history of the new commit `descendant`.
    private async isNewAncestor(ancestor: string | number, descendant: string | number): Promise<boolean> {
        const waiting = [descendant]
        const seen = new Set(waiting)
        while (waiting.length > 0) {
            const current = waiting.pop()!
            if (current === ancestor) return true
            if (typeof current === 'string') {
                if (typeof ancestor === 'string' && (await isAncestor(this.repository, ancestor, current))) {
                    return true
                }
                continue
            }
            for (const parent of this.commits[current].parents) {
                if (!seen.has(parent)) waiting.push(parent)
                seen.add(parent)
            }
        }
        return false
    }

    async replayMerge(commit: RawCommit): Promise<void> {
        if (commit.parentHashes.length > 2) throw new NeedsRebase()
        const [firstHash, secondHash] = commit.parentHashes
        const mergeBases = await readMergeBases(this.repository, firstHash, secondHash)
        if (mergeBases.length !== 1) throw new NeedsRebase()
        const first = await this.placeOf(firstHash)
        const second = await this.placeOf(secondHash)
        const base = await this.placeOf(mergeBases[0])

        // What git makes of the old parents and of the new ones, before anyone resolved anything.
        const oldMerge = await this.merger.mergeParents(
            { hash: firstHash, tree: await this.oldTreeOf(firstHash) },
            { hash: secondHash, tree: await this.oldTreeOf(secondHash) },
            await this.oldTreeOf(mergeBases[0])
        )
        const newMerge = await this.merger.merge(base.tree, first.tree, second.tree)
        // Unclean with no file named leaves nothing to compare.
        if ([oldMerge, newMerge].some((merge) => !merge.isClean && merge.conflicts.length === 0)) {
            throw new NeedsRebase()
        }
        const oldConflicts = [...oldMerge.conflicts].sort()
        const newConflicts = [...newMerge.conflicts].sort()
        if (oldConflicts.join('\0') !== newConflicts.join('\0')) {
            const differing = [
                ...oldConflicts.filter((conflict) => !newConflicts.includes(conflict)),
                ...newConflicts.filter((conflict) => !oldConflicts.includes(conflict))
            ]
            throw new NeedsRebase([...new Set(differing.map(conflictPath))])
        }

        // The same conflicts have the same answer, so those files come from the merge commit on both sides.
        const conflictedPaths = [...new Set(oldConflicts.map(conflictPath))]
        const resolved =
            conflictedPaths.length === 0
                ? undefined
                : await readEntries(this.repository, commit.hash, conflictedPaths)
        const merge = await this.merger.merge(
            { base: oldMerge.tree, changes: resolved },
            { base: newMerge.tree, changes: resolved },
            { base: commit.tree }
        )
        const tree = this.requireClean(merge)

        const parents: Rewritten[] = []
        if (first.parent !== null) parents.push(first)
        if (
            second.parent !== null &&
            second.parent !== first.parent &&
            (first.parent === null || !(await this.isNewAncestor(second.parent, first.parent)))
        ) {
            parents.push(second)
        }
        await this.place(commit, tree, parents, true)
    }

    async finish(headHash: string): Promise<DropPlan> {
        const head = await this.placeOf(headHash)
        if (head.parent === null) return { kind: 'no-commits' }
        return {
            kind: 'clean',
            commits: this.commits,
            places: new Map([...this.places].map(([hash, place]) => [hash, place.parent])),
            headTree: head.tree,
            head: head.parent
        }
    }
}

/**
 * Works out the history without the first of `commits`, as `readCommitsToRebuild` lists them, by replaying each later
 * commit's own change onto its new parent. Moves no ref and touches no file.
 */
export async function planDrop(
    repository: GitRepository,
    commits: RawCommit[],
    headHash: string
): Promise<DropPlan> {
    const [dropped, ...later] = commits
    const [emptyTree, commitChanges] = await Promise.all([
        readEmptyTree(repository),
        readCommitChanges(
            repository,
            later.filter((commit) => commit.parentHashes.length === 1)
        )
    ])
    const merger = new TreeMerger(repository, emptyTree)
    const replay = new DropReplay(repository, emptyTree, merger, commitChanges)
    for (const commit of commits) replay.remember(commit)
    try {
        await replay.dropCommit(dropped)
        for (const commit of later) {
            if (commit.parentHashes.length === 1) await replay.replayCommit(commit)
            else await replay.replayMerge(commit)
        }
    } catch (error) {
        if (!(error instanceof NeedsRebase)) throw error
        return {
            kind: 'conflicts',
            paths: error.paths.map((path) => Buffer.from(path, 'latin1').toString())
        }
    } finally {
        await merger.close()
    }
    return replay.finish(headHash)
}

/**
 * Makes the planned commits. `placeOf` has what takes each old commit's place, and `rewritten` only the commits that
 * were made again.
 */
export async function writeDropPlan(
    repository: GitRepository,
    plan: Extract<DropPlan, { kind: 'clean' }>,
    hashLength: number
): Promise<{ newHeadHash: string; placeOf: Map<string, string>; rewritten: Map<string, string> }> {
    const trees = await writeTrees(
        repository,
        plan.commits.map((commit) => commit.tree),
        hashLength
    )
    const newHashes = await writeCommits(
        repository,
        plan.commits.map(({ oldCommit, parents }, index) => ({
            tree: trees[index],
            parents,
            author: oldCommit.author,
            encoding: oldCommit.encoding,
            message: oldCommit.message
        })),
        hashLength
    )
    const hashOf = (parent: string | number): string =>
        typeof parent === 'number' ? newHashes[parent] : parent
    return {
        newHeadHash: hashOf(plan.head),
        placeOf: new Map(
            [...plan.places].flatMap(([oldHash, parent]) =>
                parent === null ? [] : [[oldHash, hashOf(parent)] as [string, string]]
            )
        ),
        rewritten: new Map(plan.commits.map(({ oldCommit }, index) => [oldCommit.hash, newHashes[index]]))
    }
}
