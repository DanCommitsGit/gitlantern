import {
    HistoryReplay,
    NeedsRebase,
    writeReplayPlan,
    type NewParent,
    type ReplayPlan
} from './history-replay'
import type { RawCommit } from './raw-commit'
import type { GitRepository } from './run-git'
import { readCommitChanges, readEmptyTree, type PendingTree } from './tree-changes'
import { TreeMerger } from './tree-merger'

export type DropPlan =
    | (ReplayPlan & {
          kind: 'clean'
          // Old commits, each with what takes its place.
          places: Map<string, NewParent>
          headTree: PendingTree
      })
    // `paths` is empty when git's rebase is needed and the files that would conflict can't be known.
    | { kind: 'conflicts'; paths: string[] }
    | { kind: 'no-commits' }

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
    const replay = new HistoryReplay(repository, emptyTree, merger, commitChanges)
    for (const commit of commits) replay.remember(commit)
    try {
        const [droppedParent] = dropped.parentHashes
        replay.places.set(
            dropped.hash,
            droppedParent === undefined ? replay.noCommit() : await replay.placeOf(droppedParent)
        )
        for (const commit of later) {
            const first = await replay.placeOf(commit.parentHashes[0])
            if (commit.parentHashes.length === 1) await replay.replayCommit(commit, first)
            else await replay.replayMerge(commit, first)
        }
        const head = await replay.placeOf(headHash)
        if (head.parent === null) return { kind: 'no-commits' }
        return {
            kind: 'clean',
            commits: replay.commits,
            places: new Map([...replay.places].map(([hash, place]) => [hash, place.parent])),
            headTree: head.tree,
            head: head.parent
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
    const { hashOf, rewritten } = await writeReplayPlan(repository, plan, hashLength)
    return {
        newHeadHash: hashOf(plan.head),
        placeOf: new Map(
            [...plan.places].flatMap(([oldHash, parent]) =>
                parent === null ? [] : [[oldHash, hashOf(parent)] as [string, string]]
            )
        ),
        rewritten
    }
}
