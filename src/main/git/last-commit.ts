import { splitCommitMessage } from '../../shared/commit-message'
import type { LastCommit } from '../../shared/commit-options'
import { readGitOutput, type GitRepository } from './run-git'

// The remote that has one of these remote branches. Remote names can contain slashes, so the longest matching name wins.
export function remoteHolding(remoteRefs: string[], remotes: string[]): string | null {
    const matching = remotes.filter((remote) =>
        remoteRefs.some((ref) => ref.startsWith(`refs/remotes/${remote}/`))
    )
    return matching.sort((first, second) => second.length - first.length)[0] ?? null
}

export async function readLastCommit(repository: GitRepository): Promise<LastCommit> {
    const [shortHash, message] = (
        await readGitOutput(repository, ['--no-optional-locks', 'show', '-s', '--format=%h%x00%B', 'HEAD'])
    ).split('\0')
    const remoteRefs = await readGitOutput(repository, [
        'for-each-ref',
        '--contains',
        'HEAD',
        '--format=%(refname)',
        'refs/remotes'
    ])
    const remotes = await readGitOutput(repository, ['remote'])

    return {
        shortHash,
        ...splitCommitMessage(message),
        pushedTo: remoteHolding(
            remoteRefs.split('\n').filter((ref) => ref !== ''),
            remotes.split('\n').filter((remote) => remote !== '')
        )
    }
}
