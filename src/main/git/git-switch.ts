import { runGit, type GitRepository } from './run-git'

/** A yes-or-no git setting's value, or `fallback` when git has none it can read. */
export async function readGitSwitch(
    repository: GitRepository,
    name: string,
    fallback: boolean
): Promise<boolean> {
    const { exitCode, stdout } = await runGit({
        ...repository,
        gitArguments: ['config', '--type=bool', '--get', name]
    })
    return exitCode === 0 ? stdout.toString().trim() === 'true' : fallback
}
