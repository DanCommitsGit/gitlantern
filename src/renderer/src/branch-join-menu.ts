import { rebasePreview, squashPreview } from './branch-join-previews'
import { currentBranchLabel } from './branch-join-text'
import type { RowMenuItem } from './components/RowMenu'

export interface BranchJoinMenu {
    currentBranchName: string | null
    hasCommits: boolean
    isRunning: boolean
    onMerge(branchName: string): void
    onSquash(branchName: string): void
    onRebase(branchName: string): void
}

// The current branch's own row gets none. Without a checked-out branch with commits, the items are greyed out.
export function branchJoinMenuItems(branchName: string, menu: BranchJoinMenu): RowMenuItem[] {
    if (branchName === menu.currentBranchName) return []
    const currentName = currentBranchLabel(menu.currentBranchName)
    const disabled = menu.isRunning || menu.currentBranchName === null || !menu.hasCommits
    return [
        {
            label: `Merge into ${currentName}…`,
            preview: null,
            disabled,
            onSelect: () => menu.onMerge(branchName)
        },
        {
            label: `Rebase ${currentName} onto ${branchName}`,
            preview: rebasePreview(branchName, currentName),
            disabled,
            onSelect: () => menu.onRebase(branchName)
        },
        {
            label: `Squash into ${currentName}`,
            preview: squashPreview(branchName, currentName),
            disabled,
            onSelect: () => menu.onSquash(branchName)
        }
    ]
}
