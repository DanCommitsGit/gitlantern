import { ArrowUp, Trash2 } from 'lucide-react'
import type { PopupMenuItem } from './popup-menu-item'
import { pushTagPreview } from './tag-previews'

export interface TagMenu {
    // Where Push tag sends the tag, or null when the repository has no remote.
    remote: string | null
    isRunning: boolean
    onPush(): void
    onDelete(): void
}

export interface TagItems {
    // Null without a remote to push to.
    push: PopupMenuItem | null
    remove: PopupMenuItem
}

export function tagItems(tagName: string, { remote, isRunning, onPush, onDelete }: TagMenu): TagItems {
    return {
        push:
            remote === null
                ? null
                : {
                      label: 'Push tag',
                      icon: ArrowUp,
                      preview: pushTagPreview(remote, tagName),
                      disabled: isRunning,
                      onSelect: onPush
                  },
        remove: {
            label: 'Delete tag…',
            icon: Trash2,
            preview: null,
            disabled: isRunning,
            onSelect: onDelete
        }
    }
}
