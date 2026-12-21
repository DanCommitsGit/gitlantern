import type { PublishTarget } from '../../shared/git-actions'
import { defaultPushRemoteOf, publishTargetOf } from '../../shared/publish-target'
import { upstreamRemoteOf } from '../../shared/remote-choice'
import type { Branch, RepositoryStatus } from '../../shared/repository-types'

export interface SyncState {
    hasRemote: boolean
    canPull: boolean
    canPush: boolean
    // ahead: commits only this branch has. behind: commits only its upstream has. Both as of the last fetch.
    ahead: number
    behind: number
    isDiverged: boolean
    // Where the first push would go; null when the branch has an upstream or can't be pushed.
    publishTarget: PublishTarget | null
    // The remote Pull takes from, which is the upstream's; null when the branch has no upstream.
    pullRemote: string | null
    // The remote Push sends to; null when the branch can't be pushed.
    pushRemote: string | null
    // True when Pull and Push use different remotes, so their buttons name them.
    isSplit: boolean
}

export function syncStateOf(status: RepositoryStatus, branches: Branch[]): SyncState {
    const currentBranch = branches.find((branch) => branch.name === status.branchName)
    const ahead = currentBranch?.ahead ?? 0
    const behind = currentBranch?.behind ?? 0
    const hasRemote = status.remotes.length > 0
    const pullRemote = upstreamRemoteOf(status)
    const pushRemote = defaultPushRemoteOf(status)

    return {
        hasRemote,
        canPull: hasRemote && status.upstream !== null,
        canPush: hasRemote && status.branchName !== null && status.hasCommits,
        ahead,
        behind,
        isDiverged: ahead > 0 && behind > 0,
        publishTarget: publishTargetOf(status),
        pullRemote,
        pushRemote,
        isSplit: pullRemote !== null && pushRemote !== null && pullRemote !== pushRemote
    }
}
