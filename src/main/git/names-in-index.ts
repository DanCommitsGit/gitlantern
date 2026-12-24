import { lstatSync } from 'node:fs'
import { join } from 'node:path'
import { trackNamesAction, unstageFromHeadAction } from '../../shared/git-actions'
import { runAction } from './run-action'
import { readGitOutput, type GitRepository } from './run-git'

// Files with only their name in the index, as after `git add --intent-to-add` or `git reset -N`.

const pathsOf = (output: string): string[] => output.split('\0').filter((path) => path !== '')

// Includes a file since deleted from disk, which status and `git diff` show as any other deletion.
async function readNames(repository: GitRepository): Promise<string[]> {
    const readAdded = async (...options: string[]): Promise<string[]> =>
        pathsOf(
            await readGitOutput(repository, [
                '--no-optional-locks',
                'diff',
                '--cached',
                ...options,
                '--name-only',
                '--no-renames',
                '--diff-filter=A',
                '-z',
                '--'
            ])
        )
    // Only the first of these counts a name as staged.
    const [withNames, staged] = await Promise.all([readAdded('--ita-visible-in-index'), readAdded()])
    const stagedPaths = new Set(staged)
    return withNames.filter((path) => !stagedPaths.has(path))
}

/** The files with only their name in the index that .gitignore matches. */
export async function readIgnoredNames(repository: GitRepository): Promise<string[]> {
    const names = new Set(await readNames(repository))
    if (names.size === 0) return []
    const ignored = await readGitOutput(repository, [
        'ls-files',
        '--cached',
        '--ignored',
        '--exclude-standard',
        '-z'
    ])
    return pathsOf(ignored).filter((path) => names.has(path))
}

/** Adds only the name of each of `paths` that is on disk but not in the index. */
export async function trackUntrackedNames(repository: GitRepository, paths: string[]): Promise<void> {
    const tracked = new Set(pathsOf(await readGitOutput(repository, ['ls-files', '-z'])))
    const { repositoryPath } = repository
    const untracked = paths.filter(
        (path) =>
            !tracked.has(path) &&
            lstatSync(join(repositoryPath, path), { throwIfNoEntry: false }) !== undefined
    )
    if (untracked.length === 0) return
    const { exitCode, output } = await runAction(repository, trackNamesAction(untracked))
    if (exitCode !== 0) throw new Error(output)
}

/**
 * Runs `action` with the names out of the index, because git can't stash or apply a stash past them, and then puts
 * back those of files still untracked, unless `leavesUntracked` says not to.
 */
export async function withoutNamesInIndex<Result>(
    repository: GitRepository,
    action: () => Promise<Result>,
    leavesUntracked: () => boolean = () => false
): Promise<Result> {
    const names = await readNames(repository)
    if (names.length === 0) return action()
    // Without a commit this fails, and then so does `action`, with git's reason.
    await runAction(repository, unstageFromHeadAction(names))
    try {
        return await action()
    } finally {
        if (!leavesUntracked()) await trackUntrackedNames(repository, names)
    }
}
