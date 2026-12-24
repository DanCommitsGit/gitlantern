import type { RemoteOnlyCommits } from '../../shared/repository-types'
import { readGitOutput, runGit, type GitRepository } from './run-git'
import { readUpstreamTarget } from './upstream-target'

function lines(output: string): string[] {
    return output.split('\n').filter((line) => line !== '')
}

// Whether every upstream commit HEAD lacks has been part of the current branch here, going by the branch's reflog,
// or by HEAD's when no branch is checked out.
async function wasEveryCommitHere(repository: GitRepository): Promise<boolean> {
    const branch = await runGit({ ...repository, gitArguments: ['symbolic-ref', '-q', 'HEAD'] })
    const reflogRef = branch.stdout.toString().trim() || 'HEAD'
    const reflogHashes = lines(await readGitOutput(repository, ['reflog', '--format=%H', reflogRef]))
    const revisions = ['@{upstream}', '^HEAD', ...reflogHashes.map((hash) => `^${hash}`)]
    const result = await runGit({
        ...repository,
        gitArguments: ['rev-list', '--max-count=1', '--ignore-missing', '--stdin'],
        stdin: revisions.map((revision) => `${revision}\n`).join('')
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.length === 0
}

export async function readRemoteOnlyCommits(repository: GitRepository): Promise<RemoteOnlyCommits> {
    const commitLines = lines(
        await readGitOutput(repository, [
            'log',
            '--no-show-signature',
            '--format=%H%x00%h%x00%s',
            'HEAD..@{upstream}'
        ])
    )
    const headShortHash = (await readGitOutput(repository, ['rev-parse', '--short', 'HEAD'])).trim()

    const commits = commitLines.map((line) => line.split('\0'))
    return {
        commits: commits.map(([, shortHash, summary]) => ({ shortHash, summary })),
        replacedHere: commits.length > 0 && (await wasEveryCommitHere(repository)),
        headShortHash,
        upstreamTarget: await readUpstreamTarget(repository)
    }
}
