import { normalize } from 'node:path'
import { readGitOutput, type GitRepository } from './run-git'

/**
 * The repository's own git folder and the folder it shares with its other worktrees, as full paths. In a linked
 * worktree both lie outside the working tree, and the shared folder holds the branches.
 */
export async function readGitFolders(repository: GitRepository): Promise<string[]> {
    const output = await readGitOutput(repository, [
        'rev-parse',
        '--path-format=absolute',
        '--git-dir',
        '--git-common-dir'
    ])
    return output
        .split('\n')
        .filter((line) => line !== '')
        .map((line) => normalize(line))
}
