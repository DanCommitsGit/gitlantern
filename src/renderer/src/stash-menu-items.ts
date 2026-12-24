import { ArchiveRestore, ClipboardPaste, GitBranchPlus, Trash2 } from 'lucide-react'
import type { Stash } from '../../shared/repository-types'
import type { PopupMenuItem } from './popup-menu-item'
import {
    applyStashPreview,
    branchFromStashPreview,
    dropAllStashesPreview,
    dropStashPreview,
    popStashPreview
} from './stash-previews'

export interface StashMenu {
    // Whether Apply and Pop stage again what was staged.
    restages: boolean
    isRunning: boolean
    onApply(): void
    onPop(): void
    onCreateBranch(): void
    onDrop(): void
}

export interface StashItems {
    apply: PopupMenuItem
    pop: PopupMenuItem
    createBranch: PopupMenuItem
    drop: PopupMenuItem
}

export function stashItems(stash: Stash, menu: StashMenu): StashItems {
    const { restages, isRunning: disabled } = menu
    return {
        apply: {
            label: 'Apply',
            icon: ClipboardPaste,
            preview: applyStashPreview(stash.index, restages),
            disabled,
            onSelect: menu.onApply
        },
        pop: {
            label: 'Pop',
            icon: ArchiveRestore,
            preview: popStashPreview(stash.index, restages),
            disabled,
            onSelect: menu.onPop
        },
        createBranch: {
            label: 'Create branch from stash…',
            icon: GitBranchPlus,
            preview: branchFromStashPreview('<name>', stash.index),
            disabled,
            onSelect: menu.onCreateBranch
        },
        drop: {
            label: 'Drop…',
            icon: Trash2,
            preview: dropStashPreview(stash.index),
            disabled,
            onSelect: menu.onDrop
        }
    }
}

export function dropAllStashesItem(isRunning: boolean, onDropAll: () => void): PopupMenuItem {
    return {
        label: 'Drop all stashes…',
        icon: Trash2,
        preview: dropAllStashesPreview(),
        disabled: isRunning,
        onSelect: onDropAll
    }
}
