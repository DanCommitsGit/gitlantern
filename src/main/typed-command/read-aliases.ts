import { runGit, type GitRepository } from '../git/run-git'

/**
 * Each alias name, in lower case, with what it runs, from both `alias.<name>` and `alias.<name>.command`. Null when git
 * can't read the config.
 */
export async function readAliases(
    repository: GitRepository & { timeoutMilliseconds?: number }
): Promise<Map<string, string> | null> {
    const result = await runGit({
        ...repository,
        gitArguments: ['config', '-z', '--get-regexp', '^alias\\.']
    })
    // git exits with 1 when nothing matches.
    if (result.exitCode !== 0 && result.exitCode !== 1) return null
    return new Map(
        result.stdout
            .toString()
            .split('\0')
            .filter((entry) => entry.includes('\n'))
            .map((entry) => {
                const lineBreak = entry.indexOf('\n')
                const name = entry.slice('alias.'.length, lineBreak).replace(/\.command$/, '')
                return [name.toLowerCase(), entry.slice(lineBreak + 1)]
            })
    )
}
