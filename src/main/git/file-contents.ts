import { lstat, readFile, writeFile } from 'node:fs/promises'
import { resolve, sep } from 'node:path'
import type { FileSource } from '../../shared/repository-types'
import { runGit, type GitRepository } from './run-git'

export async function readBlob(repository: GitRepository, objectName: string): Promise<Buffer | null> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'cat-file', 'blob', '--end-of-options', objectName]
    })
    return result.exitCode === 0 ? result.stdout : null
}

// The full path of a file in the working tree; null when `path` leads outside it.
export function workingFilePath(repository: GitRepository, path: string): string | null {
    const repositoryRoot = resolve(repository.repositoryPath)
    const filePath = resolve(repositoryRoot, path)
    return filePath.startsWith(repositoryRoot + sep) ? filePath : null
}

export async function readWorkingFile(repository: GitRepository, path: string): Promise<Buffer | null> {
    const filePath = workingFilePath(repository, path)
    if (filePath === null) return null
    try {
        // Git diffs a symbolic link's target path, not the file it points to.
        if ((await lstat(filePath)).isSymbolicLink()) return null
        return await readFile(filePath)
    } catch {
        return null
    }
}

/** Replaces a file in the working tree. Refuses a path outside it and a symbolic link, which would write elsewhere. */
export async function writeWorkingFile(
    repository: GitRepository,
    path: string,
    contents: Buffer
): Promise<void> {
    const filePath = workingFilePath(repository, path)
    if (filePath === null) throw new Error(`${path} is outside the repository`)
    if ((await lstat(filePath)).isSymbolicLink()) throw new Error(`${path} is a symbolic link`)
    await writeFile(filePath, contents)
}

/** Null when the file can't be read, such as a symbolic link or a missing file. */
export function readFileSource(repository: GitRepository, source: FileSource): Promise<Buffer | null> {
    return source.kind === 'working-tree'
        ? readWorkingFile(repository, source.path)
        : readBlob(repository, source.objectName)
}
