import { AppWindow, FolderOpen, ListX } from 'lucide-react'
import type { PopupMenuItem } from './popup-menu-item'

/** The right-click menu of a row in a list of recent repositories. */
export function recentRepositoryMenuItems(
    path: string,
    onRemoved: () => void,
    onFailure: (error: unknown) => void
): PopupMenuItem[] {
    return [
        {
            label: 'Open in new window',
            icon: AppWindow,
            preview: null,
            onSelect: () => void window.api.openRepositoryInNewWindow(path).catch(onFailure)
        },
        {
            label: 'Open folder',
            icon: FolderOpen,
            preview: null,
            onSelect: () => void window.api.openRecentRepositoryFolder(path).catch(onFailure)
        },
        {
            label: 'Remove from list',
            icon: ListX,
            preview: null,
            onSelect: () => void window.api.removeRecentRepository(path).then(onRemoved, onFailure)
        }
    ]
}
