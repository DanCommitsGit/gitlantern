import { AppWindow, FolderOpen, ListX } from 'lucide-react'
import type { RowMenuItem } from './components/RowMenu'

/** The right-click menu of a row in a list of recent repositories. */
export function recentRepositoryMenuItems(
    path: string,
    onRemoved: () => void,
    onFailure: (error: unknown) => void
): RowMenuItem[] {
    return [
        {
            label: 'Open in new window',
            icon: AppWindow,
            preview: null,
            onSelect: () => void window.api.openRepositoryInNewWindow(path).catch(onFailure)
        },
        {
            label: 'Show in folder',
            icon: FolderOpen,
            preview: null,
            onSelect: () => void window.api.showRecentRepositoryFolder(path).catch(onFailure)
        },
        {
            label: 'Remove from list',
            icon: ListX,
            preview: null,
            onSelect: () => void window.api.removeRecentRepository(path).then(onRemoved, onFailure)
        }
    ]
}
