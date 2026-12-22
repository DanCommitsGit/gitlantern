import type { RewriteBlock } from '../../shared/rewrite-blocks'
import { isAncestor } from './is-ancestor'
import type { GitRepository } from './run-git'
import { readGitOutput } from './run-git'
import { readParentHashes } from './squash-block'

/** Why the commit can't be dropped, or null when it can. */
export async function readDropBlock(
    repository: GitRepository,
    commitHash: string,
    headHash: string
): Promise<RewriteBlock | null> {
    if (!(await isAncestor(repository, commitHash, headHash))) return 'not-on-current-branch'
    const parentHashes = await readParentHashes(repository, commitHash)
    if (parentHashes.length > 1) return 'merge-commit'
    if (parentHashes.length === 1) return null
    const head = await readGitOutput(repository, ['rev-parse', headHash])
    return head.trim() === commitHash ? 'only-commit' : null
}
