import { ArrowRightLeft, Copy, GitBranchPlus, Pencil, Trash2 } from 'lucide-react'
import type { SwitchTarget } from '../../shared/git-actions'
import { branchJoinMenuItems, type BranchJoinMenu } from './branch-join-menu'
import { switchPreview } from './branch-previews'
import { branchSyncMenuItems, type BranchSyncMenu } from './branch-sync-menu'
import { copyText } from './clipboard'
import type { PopupMenuItem } from './popup-menu-item'

export interface BranchMenu extends BranchJoinMenu, BranchSyncMenu {
    isSwitching: boolean
    onSwitch(target: SwitchTarget): void
    onCreateFrom(branchName: string): void
    onRename(branchName: string): void
    onDelete(branchName: string): void
}

// Also used for a remote branch, which switches to a local branch that follows it.
export function switchBranchItem(target: SwitchTarget, menu: BranchMenu): PopupMenuItem {
    return {
        label: `Switch to ${target.name}`,
        icon: ArrowRightLeft,
        preview: switchPreview(target),
        disabled: (!target.isRemote && target.name === menu.currentBranchName) || menu.isSwitching,
        startsGroup: true,
        onSelect: () => menu.onSwitch(target)
    }
}

export function renameBranchItem(branchName: string, menu: BranchMenu): PopupMenuItem {
    return { label: 'Rename…', icon: Pencil, preview: null, onSelect: () => menu.onRename(branchName) }
}

export function deleteBranchItem(branchName: string, menu: BranchMenu): PopupMenuItem {
    return {
        label: 'Delete…',
        icon: Trash2,
        preview: null,
        disabled: branchName === menu.currentBranchName,
        startsGroup: true,
        onSelect: () => menu.onDelete(branchName)
    }
}

// The right-click menu of a local branch.
export function branchMenuItems(branchName: string, menu: BranchMenu): PopupMenuItem[] {
    return [
        ...branchSyncMenuItems(branchName, menu),
        switchBranchItem({ name: branchName, isRemote: false }, menu),
        ...branchJoinMenuItems(branchName, menu),
        {
            label: `Create branch from ${branchName}…`,
            icon: GitBranchPlus,
            preview: null,
            onSelect: () => menu.onCreateFrom(branchName)
        },
        renameBranchItem(branchName, menu),
        { label: 'Copy name', icon: Copy, preview: null, onSelect: () => copyText(branchName) },
        deleteBranchItem(branchName, menu)
    ]
}
