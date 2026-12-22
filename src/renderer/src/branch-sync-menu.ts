import { ArrowDown, ArrowUp } from 'lucide-react'
import type { Branch, Remote } from '../../shared/repository-types'
import { setPushRemotePreview, setUpstreamPreview } from './branch-previews'
import type { PopupMenuItem } from './popup-menu-item'

export interface BranchSyncMenu {
    branches: Branch[]
    remotes: Remote[]
    // Makes the branch pull from `upstream`, such as origin/main.
    onSetUpstream(branchName: string, upstream: string): void
    // Makes a plain push of the branch go to the remote.
    onSetPushRemote(branchName: string, remote: string): void
    // Opens Git settings at the setting with this key.
    onOpenGitSetting(key: string): void
}

// One item per remote, with a tick on the one a plain push of the branch goes to. Choosing the ticked one does nothing.
export function pushRemoteMenuItems(
    branchName: string,
    remoteNames: string[],
    pushRemote: string | null,
    onSetPushRemote: (branchName: string, remote: string) => void
): PopupMenuItem[] {
    return remoteNames.map((remoteName) => {
        const isChecked = remoteName === pushRemote
        return {
            label: remoteName,
            preview: setPushRemotePreview(branchName, remoteName),
            isChecked,
            onSelect: () => {
                if (!isChecked) onSetPushRemote(branchName, remoteName)
            }
        }
    })
}

// One item per remote that has a branch of the same name as of the last fetch, with a tick on the upstream.
export function pullFromMenuItems(
    branchName: string,
    upstream: string | null,
    remotes: Remote[],
    onSetUpstream: (branchName: string, upstream: string) => void
): PopupMenuItem[] {
    return remotes
        .map((remote) => ({ remote, remoteBranchName: `${remote.name}/${branchName}` }))
        .filter(({ remote, remoteBranchName }) =>
            remote.branches.some((branch) => branch.name === remoteBranchName)
        )
        .map(({ remoteBranchName }) => {
            const isChecked = remoteBranchName === upstream
            return {
                label: remoteBranchName,
                preview: setUpstreamPreview(branchName, remoteBranchName),
                isChecked,
                onSelect: () => {
                    if (!isChecked) onSetUpstream(branchName, remoteBranchName)
                }
            }
        })
}

// The Pull from and Push to submenus of a local branch. Nothing for a branch that isn't in the list.
export function branchSyncMenuItems(branchName: string, menu: BranchSyncMenu): PopupMenuItem[] {
    const branch = menu.branches.find((candidate) => candidate.name === branchName)
    if (branch === undefined) return []
    const pullItems = pullFromMenuItems(branchName, branch.upstream, menu.remotes, menu.onSetUpstream)
    const pushItems = pushRemoteMenuItems(
        branchName,
        menu.remotes.map((remote) => remote.name),
        branch.pushRemote,
        menu.onSetPushRemote
    )
    // Git settings shows remote.pushDefault on the Common page only with two or more remotes.
    if (menu.remotes.length >= 2) {
        pushItems.push({
            label: 'Push remote for all branches…',
            preview: null,
            isChecked: false,
            startsGroup: true,
            onSelect: () => menu.onOpenGitSetting('remote.pushDefault')
        })
    }
    return [
        {
            label: 'Pull from',
            icon: ArrowDown,
            preview: null,
            disabled: pullItems.length === 0,
            submenu: pullItems
        },
        {
            label: 'Push to',
            icon: ArrowUp,
            preview: null,
            disabled: pushItems.length === 0,
            submenu: pushItems
        }
    ]
}
