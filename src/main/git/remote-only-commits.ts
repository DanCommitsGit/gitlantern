import type { RemoteOnlyCommits } from '../../shared/repository-types'
import { runGit, type GitRepository } from './run-git'

async function readGitOutput(repository: GitRepository, gitArguments: string[]): Promise<string> {
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString()
}

function lines(output: string): string[] {
    return output.split('\n').filter((line) => line !== '')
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
    // shortcut: only exact hashes in the HEAD reflog count as replaced, which covers amending and rebasing. A commit that
    // merely builds on a reflog entry doesn't count, though `--force-if-includes` would accept it.
    const replacedHashes = new Set(lines(await readGitOutput(repository, ['reflog', '--format=%H', 'HEAD'])))
    const headShortHash = (await readGitOutput(repository, ['rev-parse', '--short', 'HEAD'])).trim()

    const commits = commitLines.map((line) => line.split('\0'))
    return {
        commits: commits.map(([, shortHash, summary]) => ({ shortHash, summary })),
        replacedHere: commits.length > 0 && commits.every(([hash]) => replacedHashes.has(hash)),
        headShortHash
    }
}
