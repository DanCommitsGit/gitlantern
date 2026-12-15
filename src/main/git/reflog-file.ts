import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fullRefOf } from '../../shared/reflog-names'
import type { ReflogSource } from '../../shared/reflog-types'
import { runGit, type GitRepository } from './run-git'

/**
 * The commits each entry of the reflog moved between, newest first. `git log -g` shows only the commit moved to, so
 * these come from the reflog's file. Empty when there is no file, as in a repository that stores refs as reftable.
 */
export async function readReflogFileEntries(
    repository: GitRepository,
    source: ReflogSource
): Promise<{ fromHash: string; toHash: string }[]> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'rev-parse', '--git-path', `logs/${fullRefOf(source)}`]
    })
    if (result.exitCode !== 0) return []
    let text: string
    try {
        text = await readFile(resolve(repository.repositoryPath, result.stdout.toString().trimEnd()), 'utf8')
    } catch {
        return []
    }
    return text
        .split('\n')
        .filter((line) => line !== '')
        .reverse()
        .map((line) => {
            const [fromHash, toHash] = line.split(' ', 2)
            return { fromHash, toHash }
        })
}
