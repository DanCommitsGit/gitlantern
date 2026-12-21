import { pushAction, pushToRemoteAction, type GitAction, type PublishTarget } from './git-actions'
import { configuredPushRemoteOf } from './push-remote'
import { preferredRemoteOf, upstreamRemoteOf } from './remote-choice'
import type { RepositoryStatus } from './repository-types'

// Where pushing the current branch for the first time would send it: the remote the config names for pushing, or else
// origin, or else the first remote. Null when the branch already has an upstream, or can't be pushed.
export function publishTargetOf(status: RepositoryStatus): PublishTarget | null {
    const { branchName, hasCommits, upstream, remotes } = status
    if (branchName === null || !hasCommits || upstream !== null || remotes.length === 0) return null

    return { remote: configuredPushRemoteOf(status) ?? preferredRemoteOf(remotes), branchName }
}

// The remote a push without a choice goes to, in the order git decides: the one the config names for pushing, then
// the upstream's, then the one publishing would use. Null when the branch can't be pushed.
export function defaultPushRemoteOf(status: RepositoryStatus): string | null {
    if (status.branchName === null || !status.hasCommits) return null
    return configuredPushRemoteOf(status) ?? publishTargetOf(status)?.remote ?? upstreamRemoteOf(status)
}

// The push of the current branch. Without `remote` it goes where defaultPushRemoteOf says. With one, a branch that has
// no upstream is published there, and a branch that has one is pushed there once, keeping the upstream it has.
export function pushActionOf(status: RepositoryStatus, remote?: string): GitAction {
    if (remote === undefined) return pushAction(publishTargetOf(status))
    const { branchName, remotes, upstream } = status
    if (branchName === null) throw new Error('There is no branch to push')
    if (!remotes.includes(remote)) throw new Error(`There is no remote named ${remote}`)

    const target = { remote, branchName }
    if (upstream === null) return pushAction(target)
    return remote === defaultPushRemoteOf(status) ? pushAction(null) : pushToRemoteAction(target)
}
