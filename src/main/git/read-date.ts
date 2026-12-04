import { runGit, type GitRepository } from './run-git'

// git prints these for "now", "all", "never" and "false" instead of a date.
const SPECIAL_EXPIRY_VALUES = new Set(['0', '18446744073709551615'])

// Unix seconds for a date as `git commit --date` reads it, or null when git can't read it.
// `git config --type=expiry-date` parses dates the way `git commit --date` does, and prints Unix seconds.
export async function readGitDate(repository: GitRepository, text: string): Promise<number | null> {
    const result = await runGit({
        ...repository,
        gitArguments: ['config', '--type=expiry-date', `--default=${text}`, '--get', 'gitlantern.unset-date']
    })
    const output = result.stdout.toString().trim()
    if (result.exitCode !== 0 || SPECIAL_EXPIRY_VALUES.has(output)) return null
    return Number(output)
}
