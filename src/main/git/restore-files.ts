import { resolve } from 'node:path'
import type { CommandRecord } from '../../shared/command-record'
import { restoreFilesAction } from '../../shared/git-actions'
import type { RepositoryStatus } from '../../shared/repository-types'
import { trashNameOf } from '../../shared/trash-name'
import { runAction } from './run-action'
import type { GitRepository } from './run-git'

export type MoveToTrash = (absolutePath: string) => Promise<void>

/**
 * Throws away the unstaged changes to `paths`: tracked files go back to their staged or committed version, and new
 * files go to the trash. Every path must have unstaged changes and not be in conflict.
 * Returns the git restore record, or null when every path was a new file.
 */
export async function restoreFiles(
    repository: GitRepository,
    status: RepositoryStatus,
    paths: string[],
    moveToTrash: MoveToTrash
): Promise<CommandRecord | null> {
    const trackedPaths: string[] = []
    const newPaths: string[] = []
    for (const path of paths) {
        const change = status.unstaged.find((unstaged) => unstaged.path === path)
        if (change === undefined || change.status === 'U')
            throw new Error(`${path} has no changes to restore`)
        if (change.status === '?') newPaths.push(path)
        else trackedPaths.push(path)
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
    return record
}
