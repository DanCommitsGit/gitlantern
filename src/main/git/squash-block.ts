import type { RewriteBlock } from '../../shared/rewrite-blocks'
import { isAncestor } from './is-ancestor'
import { readGitOutput, type GitRepository } from './run-git'

// Each line is a commit's hash followed by its parents' hashes.
async function readHashesWithParents(
    repository: GitRepository,
    revListArguments: string[]
): Promise<string[][]> {
    const output = await readGitOutput(repository, ['rev-list', '--parents', ...revListArguments])
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => line.split(' '))
}

export async function readParentHashes(repository: GitRepository, commitHash: string): Promise<string[]> {
    const [[, ...parentHashes]] = await readHashesWithParents(repository, [
        '--max-count=1',
        '--end-of-options',
        commitHash
    ])
    return parentHashes
}

/** Why the commit can't be squashed into the one before it, or null when it can. */
export async function readSquashBlock(
    repository: GitRepository,
    commitHash: string,
    headHash: string
): Promise<RewriteBlock | null> {
    if (!(await isAncestor(repository, commitHash, headHash))) return 'not-on-current-branch'
    const parentHashes = await readParentHashes(repository, commitHash)
    if (parentHashes.length === 0) return 'first-commit'
    if (parentHashes.length > 1) return 'merge-commit'
    const [previousHash] = parentHashes
    const descendants = await readHashesWithParents(repository, [
        '--ancestry-path',
        '--end-of-options',
        `${previousHash}..${headHash}`
    ])
    // Another child of the previous commit would keep it in the history.
    const isShared = descendants.some(
        ([hash, ...parents]) => hash !== commitHash && parents.includes(previousHash)
    )
    return isShared ? 'shared-parent' : null
}
