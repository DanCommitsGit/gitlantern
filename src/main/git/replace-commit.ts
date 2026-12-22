import { oneLineSummary, splitCommitMessage, type CommitMessage } from '../../shared/commit-message'
import { rewriteAction, rewriteTypedArguments } from '../../shared/rewrite-actions'
import type { RewriteRequest, RewriteResult } from '../../shared/rewrite-types'
import { finishRewrite } from './after-rewrite'
import { checkCommitMessage } from './commit-message-hook'
import { isAncestor } from './is-ancestor'
import { readStop } from './operation'
import type { RawCommit } from './raw-commit'
import { rewriteCommits, type CommitReplacement } from './rewrite-commits'
import { runAction } from './run-action'
import { readGitOutput, type GitRepository } from './run-git'

// Throws unless the commit can be rewritten in the repository as it is now.
export async function requireRewritable(
    repository: GitRepository,
    { commitHash, headHash }: RewriteRequest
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

interface CommitRewrite {
    headHash: string
    // As `readCommitsToRebuild` lists them.
    commits: RawCommit[]
    // What takes the place of the first of `commits`.
    replacement: Omit<CommitReplacement, 'message'>
    // Commits that become part of the replacement, and so get its new hash.
    foldedHashes: string[]
    message: CommitMessage
    // The word the reflog message starts with.
    reflogWord: 'reword' | 'squash'
}

/** Checks the message, makes the commits again and moves HEAD to them. No file changes. */
export async function replaceCommit(
    repository: GitRepository,
    { headHash, commits, replacement, foldedHashes, message, reflogWord }: CommitRewrite
): Promise<RewriteResult> {
    const shape = {
        parentHash: replacement.parentHashes[0] ?? null,
        hasMerge:
            replacement.parentHashes.length > 1 ||
            commits.slice(1).some((commit) => commit.parentHashes.length > 1)
    }

    const description = message.description === '' ? '' : `\n\n${message.description}`
    const checked = await checkCommitMessage(
        repository,
        `${message.summary}${description}`,
        rewriteTypedArguments(shape)
    )
    if ('refusal' in checked) return { record: checked.refusal, newHashes: null }

    const rebuilt = await rewriteCommits(repository, commits, { ...replacement, message: checked.message })
    const replacedHash = rebuilt.get(commits[0].hash)!
    // Folded commits are older than the replaced one, so they come first, as `git rebase` reports them.
    const newHashes = new Map([
        ...foldedHashes.map((foldedHash): [string, string] => [foldedHash, replacedHash]),
        ...rebuilt
    ])
    const subject = oneLineSummary(splitCommitMessage(checked.message).summary)
    const record = await runAction(
        repository,
        rewriteAction({
            ...shape,
            reflogMessage: `${reflogWord}: ${subject}`,
            oldHeadHash: headHash,
            newHeadHash: rebuilt.get(headHash)!
        })
    )
    if (record.exitCode !== 0) return { record, newHashes: null }
    await finishRewrite(repository, newHashes)
    return { record, newHashes: Object.fromEntries(newHashes) }
}
