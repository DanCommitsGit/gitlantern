import { isAncestor } from './is-ancestor'
import { conflictPath, mergeCommits, type TreeMerge } from './merge-trees'
import { decodeCommitText, readRawCommits, type RawCommit } from './raw-commit'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import {
    canTakeParentPaths,
    writeTrees,
    type PathChange,
    type PendingTree,
    type TreeChanges
} from './tree-changes'
import type { TreeMerger } from './tree-merger'
import { writeCommits } from './write-commits'

// An existing commit's hash, or the index of a commit still to be written; null for no commit.
export type NewParent = string | number | null

/** A tree made by replaying. */
export interface TreeState {
    tree: PendingTree
    // The changes from `oldTree`, an old commit's tree, to `tree`, once worked out.
    changesFrom?: { oldTree: string; changes: TreeChanges }
}

/** Where an old commit ends up. */
export interface Place extends TreeState {
    parent: NewParent
}

export interface PlannedCommit {
    // The commit whose author and author date the new commit gets.
    oldCommit: RawCommit
    tree: PendingTree
    parents: (string | number)[]
    // A new message, or undefined to keep the old commit's.
    message?: string
}

export interface ReplayPlan {
    commits: PlannedCommit[]
    head: string | number
}

/** A commit can't be replayed here, and git's rebase has to do it. */
export class NeedsRebase {
    constructor(
        // The latin1 reading of each conflicted path's bytes; empty when git names no file.
        readonly paths: string[] = [],
        // Whether it isn't known that anything conflicts, as with a merge of three commits.
        readonly isUnknown = false
    ) {}
}

export async function readMergeBases(
    repository: GitRepository,
    first: string,
    second: string
): Promise<string[]> {
    // Exits with 1 when the commits share no history.
    const result = await runGit({ ...repository, gitArguments: ['merge-base', '--all', first, second] })
    return result.stdout
        .toString()
        .split('\n')
        .filter((hash) => hash !== '')
}

export async function readEntries(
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

/** Makes commits again on new parents, in memory, as git's rebase would. */
export class HistoryReplay {
    readonly places = new Map<string, Place>()
    readonly commits: PlannedCommit[] = []
    // The first merge made again that was resolved by hand, with the files. git's rebase stops at such a merge.
    resolvedMerge: { commitHash: string; paths: string[] } | null = null
    // Files of a merge that were resolved by hand and no longer conflict when it is made again, by the merge's hash.
    readonly settledConflicts = new Map<string, Set<string>>()
    // Merges made again with one parent left, which git's rebase skips. A replay stops at its first conflict, so
    // merges after that one are missing.
    readonly skippedMerges = new Set<string>()
    private readonly oldTrees = new Map<string, string>()

    constructor(
        private readonly repository: GitRepository,
        readonly emptyTree: string,
        private readonly merger: TreeMerger,
        // What a commit with one parent changed.
        private readonly commitChanges: (commitHash: string) => TreeChanges,
        // For a rebase onto another place: the commit its rows go onto, and the commits it doesn't make again.
        private readonly rebase: { ontoHash: string | null; leftOut: ReadonlyMap<string, unknown> } = {
            ontoHash: null,
            leftOut: new Map()
        }
    ) {}

    remember(commit: { hash: string; tree: string }): void {
        this.oldTrees.set(commit.hash, commit.tree)
    }

    // Where a commit ends up, which is where it was when it isn't rebuilt.
    async placeOf(commitHash: string): Promise<Place> {
        const known = this.places.get(commitHash)
        if (known !== undefined) return known
        // A left-out commit's place is its parent's place, so commits built on it follow.
        if (this.rebase.leftOut.has(commitHash)) {
            const [commit] = await readRawCommits(this.repository, [commitHash])
            const [parentHash] = commit.parentHashes
            const place = parentHash === undefined ? this.noCommit() : await this.placeOf(parentHash)
            this.places.set(commitHash, place)
            return place
        }
        const unchanged = { parent: commitHash, tree: { base: await this.oldTreeOf(commitHash) } }
        this.places.set(commitHash, unchanged)
        return unchanged
    }

    // The place before the first commit.
    noCommit(): Place {
        return { parent: null, tree: { base: this.emptyTree } }
    }

    async oldTreeOf(commitHash: string | undefined): Promise<string> {
        if (commitHash === undefined) return this.emptyTree
        const known = this.oldTrees.get(commitHash)
        if (known !== undefined) return known
        const [commit] = await readRawCommits(this.repository, [commitHash])
        this.remember(commit)
        return commit.tree
    }

    async isSameTree(first: PendingTree, second: PendingTree): Promise<boolean> {
        return (await this.merger.hash(first)) === (await this.merger.hash(second))
    }

    private async changesOnto(onto: TreeState, oldTree: string): Promise<TreeChanges> {
        if (onto.changesFrom?.oldTree !== oldTree) {
            const changes = await this.merger.readChanges(oldTree, await this.merger.hash(onto.tree))
            onto.changesFrom = { oldTree, changes }
        }
        return onto.changesFrom.changes
    }

    private requireClean({ isClean, tree, conflicts }: TreeMerge): PendingTree {
        if (!isClean) throw new NeedsRebase([...new Set(conflicts.map(conflictPath))])
        return { base: tree }
    }

    /**
     * The tree with `commit`'s own change made on `onto`. `isMerged` is set when a three-way merge made it, which is when
     * the commit can turn out to change nothing.
     */
    async applyCommit(commit: RawCommit, onto: TreeState): Promise<TreeState & { isMerged: boolean }> {
        const [parentHash] = commit.parentHashes
        const oldParentTree = await this.oldTreeOf(parentHash)
        if (parentHash !== undefined) {
            const parentChanges = await this.changesOnto(onto, oldParentTree)
            if (canTakeParentPaths(this.commitChanges(commit.hash), parentChanges)) {
                const changes = parentChanges.size === 0 ? undefined : parentChanges
                return {
                    tree: { base: commit.tree, changes },
                    changesFrom: { oldTree: commit.tree, changes: parentChanges },
                    isMerged: false
                }
            }
        }
        if (commit.tree === oldParentTree) return { ...onto, isMerged: false }
        const merge = await this.merger.merge({ base: oldParentTree }, onto.tree, { base: commit.tree })
        return { tree: this.requireClean(merge), isMerged: true }
    }

    // Whether a new commit on `parents` with this tree would change nothing.
    async changesNothing(tree: PendingTree, parents: Place[]): Promise<boolean> {
        return parents.length <= 1 && this.isSameTree(tree, parents[0]?.tree ?? { base: this.emptyTree })
    }

    /** Adds a commit to make. */
    add(oldCommit: RawCommit, state: TreeState, parents: Place[], message?: string): Place {
        this.commits.push({
            oldCommit,
            tree: state.tree,
            parents: parents.map((parent) => parent.parent).filter((parent) => parent !== null),
            message
        })
        return { parent: this.commits.length - 1, tree: state.tree, changesFrom: state.changesFrom }
    }

    // Puts a commit on `parents`, or leaves it out when nothing of it is left to commit.
    private async place(
        commit: RawCommit,
        state: TreeState,
        parents: Place[],
        canLeaveOut: boolean
    ): Promise<void> {
        if (canLeaveOut && (await this.changesNothing(state.tree, parents))) {
            this.places.set(commit.hash, parents[0] ?? this.noCommit())
            return
        }
        this.places.set(commit.hash, this.add(commit, state, parents))
    }

    /** Puts a commit with at most one parent on `parent`, leaving it where it is when that is its parent already. */
    async replayCommit(commit: RawCommit, parent: Place): Promise<void> {
        if (parent.parent === (commit.parentHashes[0] ?? null)) {
            await this.placeOf(commit.hash)
            return
        }
        const applied = await this.applyCommit(commit, parent)
        const parents = parent.parent === null ? [] : [parent]
        await this.place(commit, applied, parents, applied.isMerged)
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

    /**
     * The tree and parents of a merge made again with `first` as its first parent, keeping how it was resolved. Null when
     * no parent changed. The other parents have to be placed already.
     */
    async applyMerge(
        commit: RawCommit,
        first: Place
    ): Promise<{ state: TreeState; parents: Place[] } | null> {
        const others = await Promise.all(commit.parentHashes.slice(1).map((hash) => this.placeOf(hash)))
        const newPlaces = [first, ...others]
        if (newPlaces.every((place, index) => place.parent === commit.parentHashes[index])) return null
        if (commit.parentHashes.length > 2) throw new NeedsRebase([], true)
        const [firstHash, secondHash] = commit.parentHashes
        const [second] = others
        if (await this.isOnPickedBranch(second, first)) return this.skipMerge(commit, first)
        const mergeBases = await readMergeBases(this.repository, firstHash, secondHash)
        if (mergeBases.length !== 1) throw new NeedsRebase([], true)
        const base = await this.placeOf(mergeBases[0])
        // With one side moved onto another place and one left behind, the old merge base's new place can be in neither.
        if (this.rebase.ontoHash !== null && base.parent !== null) {
            for (const side of [first.parent, second.parent]) {
                if (side === null || !(await this.isNewAncestor(base.parent, side))) {
                    throw new NeedsRebase([], true)
                }
            }
        }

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
            const stillConflicted = new Set(newConflicts.map(conflictPath))
            const settled = oldConflicts.map(conflictPath).filter((path) => !stillConflicted.has(path))
            if (settled.length > 0) this.settledConflicts.set(commit.hash, new Set(settled))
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
        if (conflictedPaths.length > 0) {
            this.resolvedMerge ??= { commitHash: commit.hash, paths: conflictedPaths }
        }

        const parents: Place[] = []
        if (first.parent !== null) parents.push(first)
        if (
            second.parent !== null &&
            second.parent !== first.parent &&
            (first.parent === null || !(await this.isNewAncestor(second.parent, first.parent)))
        ) {
            parents.push(second)
        }
        if (first.parent !== null && parents.length === 1) this.skippedMerges.add(commit.hash)
        return { state: { tree }, parents }
    }

    // Whether `second` is in the history of both `first` and the commit being rebased onto.
    private async isOnPickedBranch(second: Place, first: Place): Promise<boolean> {
        const { ontoHash } = this.rebase
        if (ontoHash === null || typeof second.parent !== 'string' || first.parent === null) return false
        return (
            (await isAncestor(this.repository, second.parent, ontoHash)) &&
            (await this.isNewAncestor(second.parent, first.parent))
        )
    }

    // git skips the merge, and only the changes made by hand in it go on top of `first`, in a commit of their own.
    private async skipMerge(
        commit: RawCommit,
        first: Place
    ): Promise<{ state: TreeState; parents: Place[] }> {
        this.skippedMerges.add(commit.hash)
        const [firstHash, secondHash] = commit.parentHashes
        // What git makes of the old parents before anyone changed anything, with the conflicted files as resolved.
        const automatic = await mergeCommits(this.repository, firstHash, secondHash)
        const conflictedPaths = [...new Set(automatic.conflicts.map(conflictPath))]
        const resolved =
            conflictedPaths.length === 0
                ? undefined
                : await readEntries(this.repository, commit.hash, conflictedPaths)
        const merge = await this.merger.merge({ base: automatic.tree, changes: resolved }, first.tree, {
            base: commit.tree
        })
        return { state: { tree: this.requireClean(merge) }, parents: [first] }
    }

    async replayMerge(commit: RawCommit, first: Place): Promise<void> {
        const merged = await this.applyMerge(commit, first)
        if (merged === null) await this.placeOf(commit.hash)
        else await this.place(commit, merged.state, merged.parents, true)
    }
}

/**
 * Makes the planned commits. `hashOf` gives the hash of a planned parent, and `rewritten` each commit that was made
 * again with its new hash.
 */
export async function writeReplayPlan(
    repository: GitRepository,
    plan: ReplayPlan,
    hashLength: number
): Promise<{ hashOf: (parent: string | number) => string; rewritten: Map<string, string> }> {
    const trees = await writeTrees(
        repository,
        plan.commits.map((commit) => commit.tree),
        hashLength
    )
    const newHashes = await writeCommits(
        repository,
        plan.commits.map(({ oldCommit, parents, message }, index) => {
            // A new message is UTF-8, so an author stored in another encoding has to be converted.
            const converts = message !== undefined && oldCommit.encoding !== null
            return {
                tree: trees[index],
                parents,
                author: converts
                    ? Buffer.from(decodeCommitText(oldCommit.author, oldCommit.encoding))
                    : oldCommit.author,
                encoding: message === undefined ? oldCommit.encoding : null,
                message: message === undefined ? oldCommit.message : Buffer.from(message)
            }
        }),
        hashLength
    )
    return {
        hashOf: (parent) => (typeof parent === 'number' ? newHashes[parent] : parent),
        rewritten: new Map(plan.commits.map(({ oldCommit }, index) => [oldCommit.hash, newHashes[index]]))
    }
}
