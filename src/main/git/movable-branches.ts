import { readGitOutput, runGit, type GitRepository } from './run-git'

export interface MovableBranch {
    name: string
    tipHash: string
}

/** The current branch's ref, or null when no branch is checked out. */
export async function readHeadRef(repository: GitRepository): Promise<string | null> {
    const result = await runGit({ ...repository, gitArguments: ['symbolic-ref', '-q', 'HEAD'] })
    return result.stdout.toString().trim() || null
}

/**
 * The local branches, other than the current one, that point at a commit about to get a new hash and can be moved to the
 * new commit. A branch checked out in another worktree is left where it is.
 */
export async function readMovableBranches(
    repository: GitRepository,
    rewrittenHashes: ReadonlySet<string>
): Promise<MovableBranch[]> {
    const [headRef, output] = await Promise.all([
        readHeadRef(repository),
        readGitOutput(repository, [
            'for-each-ref',
            '--format=%(refname)%00%(objectname)%00%(symref)%00%(worktreepath)',
            'refs/heads'
        ])
    ])
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => line.split('\0'))
        .filter(
            ([ref, tipHash, symbolicTarget, worktreePath]) =>
                ref !== headRef &&
                symbolicTarget === '' &&
                worktreePath === '' &&
                rewrittenHashes.has(tipHash)
        )
        .map(([ref, tipHash]) => ({ name: ref.slice('refs/heads/'.length), tipHash }))
}
