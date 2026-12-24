import { resolve } from 'node:path'
import type { CommandRecord } from '../../shared/command-record'
import { isNewUnstagedFile } from '../../shared/file-status'
import { restoreFilesAction, unstageFilesAction } from '../../shared/git-actions'
import type { RepositoryStatus } from '../../shared/repository-types'
import { trashNameOf } from '../../shared/trash-name'
import { runAction } from './run-action'
import type { GitRepository } from './run-git'

export type MoveToTrash = (absolutePath: string) => Promise<void>

/**
 * Throws away the unstaged changes to `paths`: tracked files go back to their staged or committed version, and new
 * files go to the trash. Every path must have unstaged changes and not be in conflict. A new file whose name is in the
 * index is also taken out of the index, and a renamed file's old path comes back.
 * Returns a failed unstage's record, else git restore's, else the unstage's, or null when neither ran.
 */
export async function restoreFiles(
    repository: GitRepository,
    status: RepositoryStatus,
    paths: string[],
    moveToTrash: MoveToTrash
): Promise<CommandRecord | null> {
    const trackedPaths: string[] = []
    const newPaths: string[] = []
    // New files whose names are in the index. `git restore` would empty one.
    const indexedNewPaths = new Set<string>()
    for (const path of paths) {
        const change = status.unstaged.find((unstaged) => unstaged.path === path)
        if (change === undefined || change.status === 'U')
            throw new Error(`${path} has no changes to restore`)
        if (!isNewUnstagedFile(change.status)) {
            trackedPaths.push(path)
            continue
        }
        newPaths.push(path)
        if (change.status !== '?') indexedNewPaths.add(path)
        if (change.status === 'R' && change.originalPath !== undefined) trackedPaths.push(change.originalPath)
    }

    let record: CommandRecord | null = null
    if (trackedPaths.length > 0) {
        record = await runAction(repository, restoreFilesAction(trackedPaths))
        if (record.exitCode !== 0) return record
    }
    for (const path of newPaths) {
        try {
            await moveToTrash(resolve(repository.repositoryPath, path))
        } catch (error) {
            throw new Error(`Couldn't move ${path} to the ${trashNameOf(process.platform)}`, { cause: error })
        }
    }
    if (indexedNewPaths.size > 0) {
        const unstaged = await runAction(
            repository,
            unstageFilesAction([...indexedNewPaths], status.hasCommits)
        )
        if (record === null || unstaged.exitCode !== 0) record = unstaged
    }
    return record
}
