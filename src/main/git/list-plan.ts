import { groupRebaseLines, type RebaseLine, type RebaseOnto, type RebaseRun } from '../../shared/rebase-list'
import {
    HistoryReplay,
    NeedsRebase,
    type NewParent,
    type Place,
    type ReplayPlan,
    type TreeState
} from './history-replay'
import { readMovedHashes } from './listed-range'
import { sideCommitsFor, type ListedCommits } from './listed-commits'
import type { RawCommit } from './raw-commit'
import type { GitRepository } from './run-git'
import { readCommitChanges, readEmptyTree, type PendingTree } from './tree-changes'
import { TreeMerger } from './tree-merger'

type Conflict = { commitHash: string; paths: string[] }

export type ListPlan = {
    // Squash and fixup commits found to change nothing before any conflict.
    redundantHashes: Set<string>
    // The first merge git's rebase would stop at because it was resolved by hand, and the files.
    resolvedMerge: Conflict | null
    // As in `HistoryReplay`, up to the first conflict.
    settledConflicts: ReadonlyMap<string, ReadonlySet<string>>
    skippedMerges: ReadonlySet<string>
    // Up to the first conflict, the commits that change nothing at the start of a new history, so that no commit is made
    // for them.
    rootlessHashes: ReadonlySet<string>
} & (
    | (ReplayPlan & {
          kind: 'clean'
          // Old commits, each with what takes its place.
          places: Map<string, NewParent>
          headTree: PendingTree
      })
    // null when git's rebase is needed and it isn't known whether anything conflicts.
    | { kind: 'conflicts'; conflict: Conflict | null }
    | { kind: 'no-commits' }
)

class ListReplay {
    // The commit being replayed, to name it when it conflicts.
    currentHash = ''
    readonly redundantHashes = new Set<string>()
    private tip!: Place

    constructor(
        private readonly replay: HistoryReplay,
        private readonly listed: ListedCommits,
        // The new message of each run's target that gets one.
        private readonly messages: ReadonlyMap<string, string>
    ) {}

    private commit(hash: string): RawCommit {
        return this.listed.commits.get(hash)!
    }

    private async replaySides(parentHashes: string[]): Promise<void> {
        for (const commit of sideCommitsFor(this.listed, parentHashes, this.replay.places)) {
            if (this.listed.leftOut.has(commit.hash)) continue
            this.currentHash = commit.hash
            const [parentHash] = commit.parentHashes
            const parent =
                parentHash === undefined ? this.replay.noCommit() : await this.replay.placeOf(parentHash)
            if (commit.parentHashes.length > 1) await this.replay.replayMerge(commit, parent)
            else await this.replay.replayCommit(commit, parent)
        }
    }

    // The target as it would be on the tip, before anything folds into it. `isUnchanged` means it needn't be made again.
    private async replayTarget(
        commit: RawCommit
    ): Promise<{ state: TreeState; parents: Place[]; canLeaveOut: boolean; isUnchanged: boolean }> {
        const asItIs = { tree: { base: commit.tree } }
        const tip = this.tip
        if (commit.parentHashes.length > 1) {
            await this.replaySides(commit.parentHashes.slice(1))
            this.currentHash = commit.hash
            const merged = await this.replay.applyMerge(commit, tip)
            if (merged !== null) return { ...merged, canLeaveOut: true, isUnchanged: false }
            const others = await Promise.all(
                commit.parentHashes.slice(1).map((hash) => this.replay.placeOf(hash))
            )
            return { state: asItIs, parents: [tip, ...others], canLeaveOut: false, isUnchanged: true }
        }
        this.currentHash = commit.hash
        const parents = tip.parent === null ? [] : [tip]
        if (tip.parent === (commit.parentHashes[0] ?? null)) {
            return { state: asItIs, parents, canLeaveOut: false, isUnchanged: true }
        }
        const applied = await this.replay.applyCommit(commit, tip)
        return { state: applied, parents, canLeaveOut: applied.isMerged, isUnchanged: false }
    }

    private async replayRun({ target, folded }: RebaseRun): Promise<void> {
        const commit = this.commit(target.commitHash)
        const message = this.messages.get(commit.hash)
        const { state, parents, canLeaveOut, isUnchanged } = await this.replayTarget(commit)
        if (isUnchanged && folded.length === 0 && message === undefined) {
            this.tip = await this.replay.placeOf(commit.hash)
            return
        }
        const isTargetEmpty = canLeaveOut && (await this.replay.changesNothing(state.tree, parents))

        let combined: TreeState = state
        let hasFoldedChange = false
        for (const line of folded) {
            this.currentHash = line.commitHash
            const next = await this.replay.applyCommit(this.commit(line.commitHash), combined)
            if (!(await this.replay.isSameTree(next.tree, combined.tree))) hasFoldedChange = true
            else if (next.isMerged) this.redundantHashes.add(line.commitHash)
            combined = next
        }

        // A run whose changes cancel out stays, as an empty commit.
        this.tip =
            isTargetEmpty && !hasFoldedChange
                ? (parents[0] ?? this.replay.noCommit())
                : this.replay.add(commit, combined, parents, message)
        for (const hash of [commit.hash, ...folded.map((line) => line.commitHash)]) {
            this.replay.places.set(hash, this.tip)
        }
    }

    // `startHash` is the commit the first line goes on. The commits of `movedHashes` count as being there too.
    async run(startHash: string | null, lines: RebaseLine[], movedHashes: string[]): Promise<Place> {
        this.tip = startHash === null ? this.replay.noCommit() : await this.replay.placeOf(startHash)
        for (const hash of movedHashes) this.replay.places.set(hash, this.tip)
        const { leadingDroppedHashes, runs } = groupRebaseLines(lines)
        for (const hash of leadingDroppedHashes) this.replay.places.set(hash, this.tip)
        for (const run of runs) {
            await this.replayRun(run)
            // A side branch from a dropped commit builds on the commit before it.
            for (const hash of run.droppedHashes) this.replay.places.set(hash, this.tip)
        }
        return this.tip
    }
}

/** Works out the history the list makes, in memory. Moves no ref and touches no file. */
export async function planRebaseList(
    repository: GitRepository,
    listed: ListedCommits,
    {
        headHash,
        baseHash,
        lines,
        onto
    }: { headHash: string; baseHash: string | null; lines: RebaseLine[]; onto: RebaseOnto | null },
    messages: ReadonlyMap<string, string>
): Promise<ListPlan> {
    const ontoHash = onto?.commitHash ?? null
    const movedHashes = await readMovedHashes(repository, { onto, baseHash }, headHash)
    const [emptyTree, commitChanges] = await Promise.all([
        readEmptyTree(repository),
        readCommitChanges(
            repository,
            [...listed.commits.values()].filter((commit) => commit.parentHashes.length === 1)
        )
    ])
    const merger = new TreeMerger(repository, emptyTree)
    const replay = new HistoryReplay(repository, emptyTree, merger, commitChanges, {
        ontoHash,
        leftOut: listed.leftOut
    })
    for (const commit of listed.commits.values()) replay.remember(commit)
    const list = new ListReplay(replay, listed, messages)
    const { redundantHashes } = list
    const asText = (paths: string[]): string[] => paths.map((path) => Buffer.from(path, 'latin1').toString())
    const found = (): Pick<
        ListPlan,
        'redundantHashes' | 'resolvedMerge' | 'settledConflicts' | 'skippedMerges' | 'rootlessHashes'
    > => {
        const merge = replay.resolvedMerge
        return {
            redundantHashes,
            resolvedMerge: merge && { ...merge, paths: asText(merge.paths) },
            settledConflicts: replay.settledConflicts,
            skippedMerges: replay.skippedMerges,
            rootlessHashes: new Set(
                [...replay.places].flatMap(([hash, place]) => (place.parent === null ? [hash] : []))
            )
        }
    }
    try {
        const head = await list.run(ontoHash ?? baseHash, lines, movedHashes)
        if (head.parent === null) return { kind: 'no-commits', ...found() }
        return {
            kind: 'clean',
            commits: replay.commits,
            places: new Map([...replay.places].map(([hash, place]) => [hash, place.parent])),
            headTree: head.tree,
            head: head.parent,
            ...found()
        }
    } catch (error) {
        if (!(error instanceof NeedsRebase)) throw error
        return {
            kind: 'conflicts',
            conflict: error.isUnknown ? null : { commitHash: list.currentHash, paths: asText(error.paths) },
            ...found()
        }
    } finally {
        await merger.close()
    }
}
