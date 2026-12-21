import { defaultPushRemoteOf } from '../../shared/publish-target'
import type { RepositoryStatus } from '../../shared/repository-types'
import type { PopupMenuItem } from './popup-menu-item'
import { pushToRemotePreview } from './sync-previews'

// One item per remote, with the remote a plain Push goes to first and ticked. Empty when the repository has fewer
// than two remotes or the branch can't be pushed, since then there is no choice to make.
export function pushMenuItems(
    status: RepositoryStatus,
    isDisabled: boolean,
    onPush: (remote: string) => void
): PopupMenuItem[] {
    const defaultRemote = defaultPushRemoteOf(status)
    if (status.remotes.length < 2 || defaultRemote === null) return []

    const remotes = [defaultRemote, ...status.remotes.filter((remote) => remote !== defaultRemote)]
    return remotes.map((remote) => ({
        label: `Push to ${remote}`,
        preview: pushToRemotePreview(status, remote),
        isChecked: remote === defaultRemote,
        disabled: isDisabled,
        onSelect: () => onPush(remote)
    }))
}
