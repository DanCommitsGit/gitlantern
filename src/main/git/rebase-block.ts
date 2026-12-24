import type { RewriteBlock } from '../../shared/rewrite-blocks'
import { isAncestor } from './is-ancestor'
import { readGitOutput, type GitRepository } from './run-git'

/** The commits from `headHash` along first parents back to `commitHash`, newest first. */
export async function readFirstParentHashes(
    repository: GitRepository,
    commitHash: string,
    headHash: string
): Promise<string[]> {
    const output = await readGitOutput(repository, [
        'rev-list',
        '--first-parent',
        headHash,
        '--not',
        `${commitHash}^@`
    ])
    return output.split('\n').filter((hash) => hash !== '')
}

/** Why an interactive rebase can't start at the commit, or null when it can. */
export async function readRebaseBlock(
    repository: GitRepository,
    commitHash: string,
    headHash: string
): Promise<RewriteBlock | null> {
    if (!(await isAncestor(repository, commitHash, headHash))) return 'not-on-current-branch'
    const hashes = await readFirstParentHashes(repository, commitHash, headHash)
    return hashes.at(-1) === commitHash ? null : 'in-merged-branch'
}
