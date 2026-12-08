import type { SwitchTarget } from '../../shared/git-actions'
import { branchJoinMenuItems, type BranchJoinMenu } from './branch-join-menu'
import { switchPreview } from './branch-previews'
import type { RowMenuItem } from './components/RowMenu'

export interface BranchMenu extends BranchJoinMenu {
    isSwitching: boolean
    onSwitch(target: SwitchTarget): void
}

// The right-click menu of a local branch.
export function branchMenuItems(branchName: string, menu: BranchMenu): RowMenuItem[] {
    const isCurrent = branchName === menu.currentBranchName
    const switchTarget = { name: branchName, isRemote: false }
    return [
        {
            label: `Switch to ${branchName}`,
            preview: switchPreview(switchTarget),
            disabled: isCurrent || menu.isSwitching,
            onSelect: () => menu.onSwitch(switchTarget)
        },
        ...branchJoinMenuItems(branchName, menu),
        { label: 'Copy name', preview: null, onSelect: () => void window.api.copyText(branchName) }
    ]
}
