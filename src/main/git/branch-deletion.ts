import type { BranchDeletion } from '../../shared/gitlantern-api'
import { readUpstream } from './branches'
import { runGit, type GitRepository } from './run-git'

async function isAncestor(repository: GitRepository, commit: string, descendant: string): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['merge-base', '--is-ancestor', commit, descendant]
    })
    if (result.exitCode === 0 || result.exitCode === 1) return result.exitCode === 0
    throw new Error(result.stderr.toString().trim())
}

// The commits reachable from the first of `deletedRefs` that no other ref or HEAD reaches. A commit only a stash keeps
// still counts as lost.
async function countLostCommits(repository: GitRepository, deletedRefs: string[]): Promise<number> {
    const result = await runGit({
        ...repository,
        gitArguments: [
            'rev-list',
            '--count',
            deletedRefs[0],
            '--not',
            ...[...deletedRefs, 'refs/stash'].map((ref) => `--exclude=${ref}`),
            '--all'
        ]
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return Number(result.stdout.toString().trim())
}

/**
 * What deleting `branchName` loses, and whether `git branch -d` would delete it. `headName` is the current branch's
 * name, or HEAD when none is checked out.
 */
export async function readBranchDeletion(
    repository: GitRepository,
    branchName: string,
    headName: string
): Promise<BranchDeletion> {
    const branchRef = `refs/heads/${branchName}`
    const upstream = await readUpstream(repository, branchName)
    // git branch -d checks against the upstream, or HEAD when the upstream is missing.
    const localOnly = {
        mergedInto: upstream?.shortName ?? headName,
        isMerged: await isAncestor(repository, branchRef, upstream?.ref ?? 'HEAD'),
        lostCommitCount: await countLostCommits(repository, [branchRef])
    }
    if (upstream?.remote == null) return { remoteBranch: null, localOnly, withRemoteBranch: null }

    // Deleting the remote branch first removes the upstream's ref too.
    return {
        remoteBranch: { remote: upstream.remote.name, branchName: upstream.remote.branchName },
        localOnly,
        withRemoteBranch: {
            mergedInto: headName,
            isMerged: await isAncestor(repository, branchRef, 'HEAD'),
            lostCommitCount: await countLostCommits(repository, [branchRef, upstream.ref])
        }
    }
}

// Reads `git worktree list --porcelain`, where each checked-out branch has a "branch refs/heads/<name>" line after its
// "worktree <path>" line.
export function worktreeOf(porcelainOutput: string, branchName: string): string | null {
    let path: string | null = null
    for (const line of porcelainOutput.split('\n')) {
        if (line.startsWith('worktree ')) path = line.slice('worktree '.length)
        else if (line === `branch refs/heads/${branchName}`) return path
    }
    return null
}

/** The folder where `branchName` is checked out, or null when no worktree has it checked out. */
export async function readWorktreeOf(repository: GitRepository, branchName: string): Promise<string | null> {
    const result = await runGit({ ...repository, gitArguments: ['worktree', 'list', '--porcelain'] })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return worktreeOf(result.stdout.toString(), branchName)
}
