import type { StashFiles } from '../../shared/repository-types'
import { readCommitFiles } from './commit-files'
import { runGit, type GitRepository } from './run-git'
import { readStashUntrackedPaths } from './stashes'

/** The files a stash holds. Git keeps the untracked ones in a commit of their own, the stash's third parent. */
export async function readStashFiles(repository: GitRepository, stashHash: string): Promise<StashFiles> {
    const tracked = await readCommitFiles(repository, stashHash)
    const result = await runGit({
        ...repository,
        gitArguments: ['rev-parse', '--verify', '--quiet', '--end-of-options', `${stashHash}^3`]
    })
    if (result.exitCode !== 0) return { files: tracked, untrackedCommitHash: null }

    const untrackedPaths = await readStashUntrackedPaths(repository, stashHash)
    return {
        files: [...tracked, ...untrackedPaths.map((path) => ({ path, status: '?' as const }))],
        untrackedCommitHash: result.stdout.toString().trim()
    }
}
