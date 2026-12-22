import type { ShortCommit } from '../../shared/repository-types'
import { readGitOutput, type GitRepository } from './run-git'

export async function readShortCommit(repository: GitRepository, commitHash: string): Promise<ShortCommit> {
    const [shortHash, summary] = (
        await readGitOutput(repository, [
            '--no-optional-locks',
            'show',
            '-s',
            '--format=%h%x00%s',
            commitHash
        ])
    )
        .trim()
        .split('\0')
    return { shortHash, summary }
}
