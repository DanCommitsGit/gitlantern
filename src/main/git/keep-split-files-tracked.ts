import { lstatSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { join, resolve } from 'node:path'
import { trackNamesAction } from '../../shared/git-actions'
import { runAction } from './run-action'
import { readGitOutput, type GitRepository } from './run-git'

// Read without running git, because this is looked up after every unstage.
async function readEditedCommitHash({ repositoryPath }: GitRepository): Promise<string | null> {
    try {
        let gitFolder = join(repositoryPath, '.git')
        // In a linked worktree or submodule, .git is a file naming the git folder.
        if ((await stat(gitFolder)).isFile()) {
            const pointer = await readFile(gitFolder, 'utf8')
            gitFolder = resolve(repositoryPath, pointer.replace(/^gitdir: /, '').trim())
        }
        // Git keeps this file while a rebase waits at an `edit` line.
        return (await readFile(join(gitFolder, 'rebase-merge', 'amend'), 'utf8')).trim()
    } catch {
        return null
    }
}

const pathsOf = (output: string): string[] => output.split('\0').filter((path) => path !== '')

/**
 * While a rebase is stopped to edit a commit, puts back in the index the name of any untracked file that commit added.
 * `git rebase --continue` would otherwise leave the file out of every commit.
 */
export async function keepSplitFilesTracked(repository: GitRepository): Promise<void> {
    const commitHash = await readEditedCommitHash(repository)
    if (commitHash === null) return
    const added = pathsOf(
        await readGitOutput(repository, [
            'log',
            '-1',
            '--root',
            '--diff-merges=first-parent',
            '--no-renames',
            '--diff-filter=A',
            '--name-only',
            '--format=',
            '-z',
            commitHash
        ])
    )
    const tracked = new Set(pathsOf(await readGitOutput(repository, ['ls-files', '-z'])))
    const { repositoryPath } = repository
    const untracked = added.filter(
        (path) =>
            !tracked.has(path) &&
            lstatSync(join(repositoryPath, path), { throwIfNoEntry: false }) !== undefined
    )
    if (untracked.length === 0) return
    const { exitCode, output } = await runAction(repository, trackNamesAction(untracked))
    if (exitCode !== 0) throw new Error(output)
}
