import { setConfigAction, type GitAction } from './git-actions'
import type { RepositoryStatus } from './repository-types'

// The push remote settings of one branch, with the remotes that exist. A RepositoryStatus holds them for its current branch.
export interface PushRemoteSettings {
    remotes: string[]
    // branch.<name>.pushRemote; null when it is not set.
    branchPushRemote: string | null
}

// The remote git pushes the current branch to when the config names one: the branch's own setting, or else the one for
// all branches. Null when neither is set or the remote it names doesn't exist.
export function configuredPushRemoteOf(status: RepositoryStatus): string | null {
    const remote = status.branchPushRemote ?? status.allBranchesPushRemote
    return remote !== null && status.remotes.includes(remote) ? remote : null
}

// The command that sets `branchName`'s own push remote, or null when the setting already names `remote`.
export function branchPushRemoteActionOf(
    branchName: string,
    settings: PushRemoteSettings,
    remote: string
): GitAction | null {
    if (remote === settings.branchPushRemote) return null
    if (!settings.remotes.includes(remote)) throw new Error(`There is no remote named ${remote}`)
    return setConfigAction(`branch.${branchName}.pushRemote`, remote)
}
