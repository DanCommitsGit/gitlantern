import { oneLineSummary, splitCommitMessage } from '../../shared/commit-message'
import { rewordAction, rewordTypedArguments } from '../../shared/rewrite-actions'
import type { RewordRequest, RewordResult } from '../../shared/rewrite-types'
import { finishRewrite } from './after-rewrite'
import { checkCommitMessage } from './commit-message-hook'
import { isAncestor } from './is-ancestor'
import { readStop } from './operation'
import { readCommitsToRebuild, rewriteCommits } from './rewrite-commits'
import { runAction } from './run-action'
import { readGitOutput, type GitRepository } from './run-git'

// Throws unless the commit can be rewritten in the repository as it is now.
async function requireRewritable(
    repository: GitRepository,
    commitHash: string,
    headHash: string
): Promise<void> {
    const { isStopped, hasConflicts } = await readStop(repository)
    if (hasConflicts) throw new Error('Resolve the conflicts first')
    if (isStopped) throw new Error('Finish or abort the stopped git command first')
    if ((await readGitOutput(repository, ['rev-parse', 'HEAD'])).trim() !== headHash) {
        throw new Error('The current branch moved. Close this dialog and try again.')
    }
    if (!(await isAncestor(repository, commitHash, headHash))) {
        throw new Error('The commit is not on the current branch')
    }
}

/** Changes a commit's message. The commit and every later one get new hashes, and no file changes. */
export async function rewordCommit(
    repository: GitRepository,
    { commitHash, headHash, message }: RewordRequest
): Promise<RewordResult> {
    await requireRewritable(repository, commitHash, headHash)
    const commits = await readCommitsToRebuild(repository, commitHash, headHash)
    const [target] = commits
    const shape = {
        parentHash: target.parentHashes[0] ?? null,
        hasMerge: commits.some((commit) => commit.parentHashes.length > 1)
    }

    const description = message.description === '' ? '' : `\n\n${message.description}`
    const checked = await checkCommitMessage(
        repository,
        `${message.summary}${description}`,
        rewordTypedArguments(shape)
    )
    if ('refusal' in checked) return { record: checked.refusal, newHashes: null }

    const newHashes = await rewriteCommits(repository, commits, {
        parentHashes: target.parentHashes,
        authorCommit: target,
        message: checked.message
    })
    const newHeadHash = newHashes.get(headHash)!
    const record = await runAction(
        repository,
        rewordAction({
            ...shape,
            subject: oneLineSummary(splitCommitMessage(checked.message).summary),
            oldHeadHash: headHash,
            newHeadHash
        })
    )
    if (record.exitCode !== 0) return { record, newHashes: null }
    await finishRewrite(repository, newHashes)
    return { record, newHashes: Object.fromEntries(newHashes) }
}
