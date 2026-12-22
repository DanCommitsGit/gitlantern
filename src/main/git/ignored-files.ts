import { readGitOutput, type GitRepository } from './run-git'

const LIST_IGNORED = ['ls-files', '--others', '--ignored', '--exclude-standard', '-z']

/** The ignored files, with a wholly ignored folder as one path ending in a slash. */
export async function readIgnoredPaths(repository: GitRepository): Promise<string[]> {
    const output = await readGitOutput(repository, [...LIST_IGNORED, '--directory', '--no-empty-directory'])
    return output.split('\0').filter(Boolean)
}

/** Every ignored file that `paths` name or contain. */
export async function readIgnoredFilesUnder(repository: GitRepository, paths: string[]): Promise<string[]> {
    const output = await readGitOutput(repository, ['--literal-pathspecs', ...LIST_IGNORED, '--', ...paths])
    return output.split('\0').filter(Boolean)
}
