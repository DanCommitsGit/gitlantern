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

// The right-click menu of a local branch.
export function branchMenuItems(branchName: string, menu: BranchMenu): PopupMenuItem[] {
    const isCurrent = branchName === menu.currentBranchName
    const switchTarget = { name: branchName, isRemote: false }
    return [
        ...branchSyncMenuItems(branchName, menu),
        {
            label: `Switch to ${branchName}`,
            icon: ArrowRightLeft,
            preview: switchPreview(switchTarget),
            disabled: isCurrent || menu.isSwitching,
            startsGroup: true,
            onSelect: () => menu.onSwitch(switchTarget)
        },
        ...branchJoinMenuItems(branchName, menu),
        {
            label: `Create branch from ${branchName}…`,
            icon: GitBranchPlus,
            preview: null,
            onSelect: () => menu.onCreateFrom(branchName)
        },
        { label: 'Rename…', icon: Pencil, preview: null, onSelect: () => menu.onRename(branchName) },
        { label: 'Copy name', icon: Copy, preview: null, onSelect: () => copyText(branchName) },
        {
            label: 'Delete…',
            icon: Trash2,
            preview: null,
            disabled: isCurrent,
            startsGroup: true,
            onSelect: () => menu.onDelete(branchName)
        }
    ]
}
