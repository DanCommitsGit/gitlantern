import { copyFile, mkdtemp, rm, stat, utimes } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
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

const COPY_ATTEMPTS = 5
const COPY_RETRY_MILLISECONDS = 50

async function copyIndex(indexPath: string, indexCopy: string): Promise<void> {
    for (let attempt = 1; ; attempt++) {
        try {
            const { atime, mtimeMs } = await stat(indexPath)
            await copyFile(indexPath, indexCopy)
            // git compares the contents of files that are as new as the index, so a newer copy could hide an edit. A
            // date holds whole milliseconds, so this sets the millisecond before.
            await utimes(indexCopy, atime, new Date(Math.floor(mtimeMs) - 1))
            return
        } catch (error) {
            const { code } = error as NodeJS.ErrnoException
            // A repository that has never staged anything has no index file yet.
            if (code === 'ENOENT') return
            // Windows refuses to open the index while git replaces it.
            const isBeingReplaced = code === 'EPERM' || code === 'EBUSY' || code === 'EACCES'
            if (!isBeingReplaced || attempt === COPY_ATTEMPTS) throw error
            await wait(COPY_RETRY_MILLISECONDS)
        }
    }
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
        await copyIndex(indexPath, indexCopy)
        return await work(indexCopy)
    } finally {
        await rm(folder, { recursive: true, force: true })
    }
}
