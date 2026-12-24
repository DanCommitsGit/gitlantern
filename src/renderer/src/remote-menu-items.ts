import { Copy, Pencil, RefreshCw, Trash2 } from 'lucide-react'
import type { Remote } from '../../shared/repository-types'
import { withoutUrlCredentials } from '../../shared/url-credentials'
import { copyText } from './clipboard'
import type { PopupMenuItem } from './popup-menu-item'
import { editRemotePreview, fetchRemotePreview, removeRemotePreview } from './remote-previews'

export interface RemoteMenu {
    isRunning: boolean
    onFetch(): void
    onEdit(): void
    onRemove(): void
}

export interface RemoteItems {
    fetch: PopupMenuItem
    copyUrl: PopupMenuItem
    edit: PopupMenuItem
    remove: PopupMenuItem
}

export function remoteItems(remote: Remote, menu: RemoteMenu): RemoteItems {
    const { isRunning: disabled } = menu
    return {
        fetch: {
            label: 'Fetch',
            icon: RefreshCw,
            preview: fetchRemotePreview(remote.name),
            disabled,
            onSelect: menu.onFetch
        },
        copyUrl: {
            label: 'Copy URL',
            icon: Copy,
            preview: null,
            onSelect: () => copyText(remote.url, withoutUrlCredentials(remote.url))
        },
        edit: {
            label: 'Edit…',
            icon: Pencil,
            preview: editRemotePreview(remote),
            disabled,
            onSelect: menu.onEdit
        },
        remove: {
            label: 'Remove…',
            icon: Trash2,
            preview: removeRemotePreview(remote.name),
            disabled,
            onSelect: menu.onRemove
        }
    }
}
