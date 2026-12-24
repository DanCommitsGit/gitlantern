import { runGit, type GitRepository } from './run-git'

/** Whether `descendant` is `commit` or has it in its history. */
export async function isAncestor(
    repository: GitRepository,
    commit: string,
    descendant: string
): Promise<boolean> {
    const result = await runGit({
        ...repository,
        gitArguments: ['merge-base', '--is-ancestor', '--end-of-options', commit, descendant]
    })
    if (result.exitCode === 0 || result.exitCode === 1) return result.exitCode === 0
    throw new Error(result.stderr.toString().trim())
}
