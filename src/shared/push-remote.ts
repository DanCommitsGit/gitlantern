import { setConfigAction, unsetConfigAction, type GitAction } from './git-actions'
import type { RepositoryStatus } from './repository-types'

// What to set for each of the two settings that choose the remote of a plain push: a remote name to set it, null to
// remove it, or undefined to leave it alone.
export interface PushRemoteChanges {
    // branch.<name>.pushRemote of the branch being changed.
    branch?: string | null
    // remote.pushDefault.
    allBranches?: string | null
}

// The push remote settings of one branch, with the remotes that exist. A RepositoryStatus holds them for its current branch.
export interface PushRemoteSettings {
    // The branch `branchPushRemote` belongs to; null when not on a branch.
    branchName: string | null
    remotes: string[]
    // branch.<branchName>.pushRemote; null when it is not set.
    branchPushRemote: string | null
    // remote.pushDefault; null when it is not set.
    allBranchesPushRemote: string | null
}

// The remote git pushes the current branch to when the config names one: the branch's own setting, or else the one for
// all branches. Null when neither is set or the remote it names doesn't exist.
export function configuredPushRemoteOf(status: RepositoryStatus): string | null {
    const remote = status.branchPushRemote ?? status.allBranchesPushRemote
    return remote !== null && status.remotes.includes(remote) ? remote : null
}

// The commands that make the settings match `changes`, leaving out those that already match.
export function pushRemoteActionsOf(settings: PushRemoteSettings, changes: PushRemoteChanges): GitAction[] {
    const { branchName, remotes } = settings
    const settingChanges = [
        {
            name: `branch.${branchName}.pushRemote`,
            current: settings.branchPushRemote,
            wanted: changes.branch
        },
        { name: 'remote.pushDefault', current: settings.allBranchesPushRemote, wanted: changes.allBranches }
    ]
    if (changes.branch !== undefined && branchName === null) throw new Error('There is no branch to change')

    const actions: GitAction[] = []
    for (const { name, current, wanted } of settingChanges) {
        if (wanted === undefined || wanted === current) continue
        if (wanted === null) {
            actions.push(unsetConfigAction(name))
        } else if (remotes.includes(wanted)) {
            actions.push(setConfigAction(name, wanted))
        } else {
            throw new Error(`There is no remote named ${wanted}`)
        }
    }
    return actions
}
