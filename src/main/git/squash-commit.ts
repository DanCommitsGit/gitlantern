import { REWRITE_BLOCK_REASONS } from '../../shared/rewrite-blocks'
import type { RewriteRequest, RewriteResult } from '../../shared/rewrite-types'
import { readRawCommits } from './raw-commit'
import { replaceCommit, requireRewritable } from './replace-commit'
import { readCommitsToRebuild } from './rewrite-commits'
import type { GitRepository } from './run-git'
import { readSquashBlock } from './squash-block'

/**
 * Makes one commit of a commit and the one before it, with the later commit's files and the earlier one's parents and
 * author. Every commit after the two gets a new hash.
 */
export async function squashCommit(
    repository: GitRepository,
    request: RewriteRequest
): Promise<RewriteResult> {
    await requireRewritable(repository, request)
    const block = await readSquashBlock(repository, request.commitHash, request.headHash)
    // requireRewritable has refused a commit that isn't on the current branch.
    if (block !== null && block !== 'not-on-current-branch')
        throw new Error(REWRITE_BLOCK_REASONS.squash[block])

    const commits = await readCommitsToRebuild(repository, request.commitHash, request.headHash)
    const [previousHash] = commits[0].parentHashes
    const [previous] = await readRawCommits(repository, [previousHash])
    return replaceCommit(repository, {
        headHash: request.headHash,
        commits,
        replacement: { parentHashes: previous.parentHashes, authorCommit: previous },
        foldedHashes: [previousHash],
        message: request.message,
        movesOtherBranches: request.movesOtherBranches,
        reflogWord: 'squash'
    })
}
