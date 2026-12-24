import type { RewriteRequest, RewriteResult } from '../../shared/rewrite-types'
import { replaceCommit, requireRewritable } from './replace-commit'
import { readCommitsToRebuild } from './rewrite-commits'
import type { GitRepository } from './run-git'

/** Changes a commit's message. The commit and every later one get new hashes. */
export async function rewordCommit(
    repository: GitRepository,
    request: RewriteRequest
): Promise<RewriteResult> {
    await requireRewritable(repository, request)
    const commits = await readCommitsToRebuild(repository, request.commitHash, request.headHash)
    const [target] = commits
    return replaceCommit(repository, {
        headHash: request.headHash,
        commits,
        replacement: { parentHashes: target.parentHashes, authorCommit: target },
        foldedHashes: [],
        message: request.message,
        movesOtherBranches: request.movesOtherBranches,
        reflogWord: 'reword'
    })
}
