import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { Operation } from '../../shared/repository-types'
import { shortHashOf } from '../../shared/short-hash'
import { readGitFolders } from './git-folders'
import { readGitOutput, type GitRepository } from './run-git'

async function readGitFile(gitFolder: string, name: string): Promise<string | null> {
    try {
        return (await readFile(join(gitFolder, name), 'utf8')).trim()
    } catch {
        return null
    }
}

// A branch at the commit, local ones first, or else the commit's short hash.
async function nameOfCommit(repository: GitRepository, commitHash: string): Promise<string> {
    const output = await readGitOutput(repository, [
        'for-each-ref',
        `--points-at=${commitHash}`,
        '--format=%(refname:short)',
        'refs/heads',
        'refs/remotes'
    ])
    return output.split('\n').find((name) => name !== '') ?? shortHashOf(commitHash)
}

/**
 * The operation git stopped in the middle of, read from the files git keeps in the git folder while it waits.
 * Conflicts left by `git stash pop`, `git am` or a rebase with the apply backend have none.
 */
export async function readOperation(
    repository: GitRepository,
    branchName: string | null
): Promise<Operation | null> {
    const [gitFolder] = await readGitFolders(repository)
    const currentName = async (): Promise<string> =>
        branchName ?? shortHashOf(await readGitOutput(repository, ['rev-parse', 'HEAD']))

    const rebasedBranch = await readGitFile(gitFolder, join('rebase-merge', 'head-name'))
    if (rebasedBranch !== null) {
        const onto = await readGitFile(gitFolder, join('rebase-merge', 'onto'))
        const origHead = await readGitFile(gitFolder, join('rebase-merge', 'orig-head'))
        return {
            kind: 'rebase',
            oursName: onto === null ? 'HEAD' : await nameOfCommit(repository, onto),
            theirsName: rebasedBranch.startsWith('refs/heads/')
                ? rebasedBranch.slice('refs/heads/'.length)
                : shortHashOf(origHead ?? '')
        }
    }

    const mergeHead = await readGitFile(gitFolder, 'MERGE_HEAD')
    if (mergeHead !== null) {
        // MERGE_HEAD lists one commit per line, several for an octopus merge.
        const theirsName = await nameOfCommit(repository, mergeHead.split('\n')[0])
        return { kind: 'merge', oursName: await currentName(), theirsName }
    }

    for (const [kind, file] of [
        ['cherry-pick', 'CHERRY_PICK_HEAD'],
        ['revert', 'REVERT_HEAD']
    ] as const) {
        const commitHash = await readGitFile(gitFolder, file)
        if (commitHash !== null)
            return { kind, oursName: await currentName(), theirsName: shortHashOf(commitHash) }
    }
    return null
}
