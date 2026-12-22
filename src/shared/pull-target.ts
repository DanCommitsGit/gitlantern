import { pullAction, pullFromRemoteAction, type GitAction, type PullMode } from './git-actions'
import { upstreamRemoteOf } from './remote-choice'
import type { RepositoryStatus } from './repository-types'

// The pull of the current branch. Without `remote`, or with the remote the branch's upstream is on, pulls the upstream.
// With another remote, pulls that remote's branch of the same name once and the branch keeps its upstream.
export function pullActionOf(status: RepositoryStatus, mode: PullMode | null, remote?: string): GitAction {
    if (remote === undefined || remote === upstreamRemoteOf(status)) return pullAction(mode)
    const { branchName, remotes } = status
    if (branchName === null) throw new Error('There is no branch to pull into')
    if (!remotes.includes(remote)) throw new Error(`There is no remote named ${remote}`)

    return pullFromRemoteAction(mode, { remote, branchName })
}

// The remote branch that pull brings in, such as origin/main, or null when there is none.
export function pulledBranchOf(status: RepositoryStatus, remote?: string): string | null {
    if (remote === undefined || remote === upstreamRemoteOf(status)) return status.upstream
    return `${remote}/${status.branchName}`
}
