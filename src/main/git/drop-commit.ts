import { oneLineSummary, splitCommitMessage } from '../../shared/commit-message'
import { moveHeadAction, rewriteTypedArguments } from '../../shared/rewrite-actions'
import { REWRITE_BLOCK_REASONS } from '../../shared/rewrite-blocks'
import type { DropRequest, DropResult } from '../../shared/rewrite-types'
import { finishRewrite } from './after-rewrite'
import { readDropBlock } from './drop-block'
import { planDrop, writeDropPlan, type DropPlan } from './drop-plan'
import { writeHandChanges } from './hand-changes'
import { rebaseWithout } from './interactive-rebase'
import { isAncestor } from './is-ancestor'
import { moveToCommit } from './move-to-commit'
import { readMovableBranches, type MovableBranch } from './movable-branches'
import { decodeCommitText, type RawCommit } from './raw-commit'
import { runRebaseStep } from './rebase-step'
import { requireRewritable } from './replace-commit'
import { readCommitsToRebuild } from './rewrite-commits'
import { readGitOutput, type GitRepository } from './run-git'
import { readStagedChanges } from './staged-changes'

interface Drop {
    headHash: string
    // As `readCommitsToRebuild` lists them, the dropped commit first.
    commits: RawCommit[]
    movableBranches: MovableBranch[]
    movesOtherBranches: boolean
    typedArguments: string[]
}

const UNSTOPPED = { isStopped: false, hasConflicts: false }

// Each commit after the dropped one with its new hash, when the rebase kept all of them.
async function readRebasedHashes(
    repository: GitRepository,
    { headHash, commits }: Drop
): Promise<Record<string, string> | null> {
    const [{ hash, parentHashes }] = commits
    const listed = async (to: string, from: string | undefined): Promise<string[]> =>
        (
            await readGitOutput(repository, [
                'rev-list',
                '--topo-order',
                to,
                ...(from === undefined ? [] : [`^${from}`])
            ])
        )
            .split('\n')
            .filter((listedHash) => listedHash !== '')
    const [oldHashes, newHashes] = await Promise.all([
        listed(headHash, hash),
        listed('HEAD', parentHashes[0])
    ])
    if (oldHashes.length !== newHashes.length) return null
    return Object.fromEntries(oldHashes.map((oldHash, index) => [oldHash, newHashes[index]]))
}

function messageOf({ message, encoding }: RawCommit): string {
    return decodeCommitText(message, encoding)
}

async function dropByMoving(
    repository: GitRepository,
    drop: Drop,
    plan: Extract<DropPlan, { kind: 'clean' }>
): Promise<DropResult> {
    const { headHash, commits, movableBranches, movesOtherBranches, typedArguments } = drop
    const { newHeadHash, placeOf, rewritten } = await writeDropPlan(repository, plan, commits[0].hash.length)
    const branchMoves = (movesOtherBranches ? movableBranches : []).flatMap(({ name, tipHash }) => {
        const newHash = placeOf.get(tipHash)
        return newHash === undefined ? [] : [{ name, oldHash: tipHash, newHash }]
    })
    const { record, hasMoved, hasStashConflict } = await moveToCommit(repository, {
        oldHeadHash: headHash,
        newHeadHash,
        typedArguments,
        moveRefs: moveHeadAction({
            typedArguments,
            reflogMessage: `drop: ${oneLineSummary(splitCommitMessage(messageOf(commits[0])).summary)}`,
            oldHeadHash: headHash,
            newHeadHash,
            branchMoves
        })
    })
    if (hasMoved) await finishRewrite(repository, rewritten)
    return {
        ...UNSTOPPED,
        record,
        newHashes: hasMoved ? Object.fromEntries(rewritten) : null,
        hasStashConflict
    }
}

async function dropByRebasing(repository: GitRepository, drop: Drop): Promise<DropResult> {
    const { headHash, commits, movableBranches, movesOtherBranches, typedArguments } = drop
    const [dropped, ...later] = commits
    const keptRefs = await readGitOutput(repository, [
        'for-each-ref',
        `--points-at=${dropped.hash}`,
        '--format=%(refname)',
        'refs/heads'
    ])
    const handChanges = await Promise.all(
        [...(await writeHandChanges(repository, later, () => false))].map(async ([mergeHash, commitHash]) => {
            const [first, second] = later.find((commit) => commit.hash === mergeHash)!.parentHashes
            // git skips a merge of a branch that has nothing left, so the hand changes need a commit of their own.
            const isSkipped =
                second === dropped.hash &&
                dropped.parentHashes.length === 1 &&
                (await isAncestor(repository, dropped.parentHashes[0], first))
            return { mergeHash, commitHash, command: isSkipped ? ('pick' as const) : ('fixup' as const) }
        })
    )
    // Read now because a rebase that finishes without stopping leaves no autostash to read the staged changes from.
    const stagedBefore = await readStagedChanges(repository, headHash)
    const step = await runRebaseStep(
        repository,
        () =>
            rebaseWithout(repository, {
                droppedHash: dropped.hash,
                parentHash: dropped.parentHashes[0] ?? null,
                hasMerge: later.some((commit) => commit.parentHashes.length > 1),
                movesOtherBranches: movesOtherBranches && movableBranches.length > 0,
                keptRefs: keptRefs.split('\n').filter((ref) => ref !== ''),
                handChanges,
                typedArguments
            }),
        stagedBefore
    )
    const hasFinished = !step.isStopped && step.record.exitCode === 0
    return {
        ...step,
        newHashes: hasFinished ? await readRebasedHashes(repository, drop) : null
    }
}

/**
 * Removes a commit and its changes from the current branch. Moves to the new commits directly when `planDrop` can make
 * them, and otherwise runs git's rebase, which can stop for conflicts to be resolved.
 */
export async function dropCommit(repository: GitRepository, request: DropRequest): Promise<DropResult> {
    const { commitHash, headHash, movesOtherBranches } = request
    await requireRewritable(repository, request)
    const block = await readDropBlock(repository, commitHash, headHash)
    // requireRewritable has refused a commit that isn't on the current branch.
    if (block !== null && block !== 'not-on-current-branch')
        throw new Error(REWRITE_BLOCK_REASONS.drop[block])

    const commits = await readCommitsToRebuild(repository, commitHash, headHash)
    const [dropped, ...later] = commits
    const movableBranches = await readMovableBranches(repository, new Set(later.map((commit) => commit.hash)))
    const drop: Drop = {
        headHash,
        commits,
        movableBranches,
        movesOtherBranches,
        typedArguments: rewriteTypedArguments({
            parentHash: dropped.parentHashes[0] ?? null,
            hasMerge: later.some((commit) => commit.parentHashes.length > 1),
            movesOtherBranches: movableBranches.length === 0 ? null : movesOtherBranches
        })
    }

    const plan = await planDrop(repository, commits, headHash)
    if (plan.kind === 'no-commits') throw new Error('Dropping this commit would leave no commits')
    return plan.kind === 'clean' ? dropByMoving(repository, drop, plan) : dropByRebasing(repository, drop)
}
