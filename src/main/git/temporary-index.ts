import { copyFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { readGitOutput, runGit, type GitRepository } from './run-git'

// Repository folder to its index file, which stays in the same place while the repository exists.
const indexPaths = new Map<string, string>()

async function readIndexPath(repository: GitRepository): Promise<string> {
    const known = indexPaths.get(repository.repositoryPath)
    if (known !== undefined) return known
    const indexPath = (
        await readGitOutput(repository, ['rev-parse', '--path-format=absolute', '--git-path', 'index'])
    ).trim()
    indexPaths.set(repository.repositoryPath, indexPath)
    return indexPath
}

/** Runs git against `indexFile` instead of the repository's index, and throws when it fails. */
export async function runWithIndex(
    repository: GitRepository,
    indexFile: string,
    gitArguments: string[],
    stdin?: string
): Promise<string> {
    const result = await runGit({
        ...repository,
        gitArguments,
        stdin,
        environment: { GIT_INDEX_FILE: indexFile }
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString()
}

/** Calls `work` with a copy of the index, so what it does to the copy never touches the real index. */
export async function withIndexCopy<Result>(
    repository: GitRepository,
    work: (indexFile: string) => Promise<Result>
): Promise<Result> {
    const indexPath = await readIndexPath(repository)
    const folder = await mkdtemp(join(tmpdir(), 'gitlantern-index-'))
    const indexCopy = join(folder, 'index')
    try {
        await copyFile(indexPath, indexCopy).catch((error: NodeJS.ErrnoException) => {
            // A repository that has never staged anything has no index file yet.
            if (error.code !== 'ENOENT') throw error
        })
        return await work(indexCopy)
    } finally {
        await rm(folder, { recursive: true, force: true })
    }
}
