import type { PublishTarget } from '../../shared/git-actions'
import { readGitOutput, type GitRepository } from './run-git'

// The remote and branch the current branch's upstream points at. Throws when the branch has no upstream.
export async function readUpstreamTarget(repository: GitRepository): Promise<PublishTarget> {
    const headRef = (await readGitOutput(repository, ['symbolic-ref', '-q', 'HEAD'])).trim()
    const output = await readGitOutput(repository, [
        'for-each-ref',
        '--format=%(upstream:remotename)%00%(upstream:remoteref)',
        headRef
    ])
    const [remote, remoteRef] = output.trim().split('\0')
    if (!remote || !remoteRef?.startsWith('refs/heads/'))
        throw new Error('The current branch has no upstream branch')
    return { remote, branchName: remoteRef.slice('refs/heads/'.length) }
}
