import { ArrowUpToLine, Combine, GitCompare, GitMerge } from 'lucide-react'
import { rebasePreview, squashPreview } from './branch-join-previews'
import { currentBranchLabel } from './branch-join-text'
import type { PopupMenuItem } from './popup-menu-item'

export interface BranchJoinMenu {
    currentBranchName: string | null
    hasCommits: boolean
    isRunning: boolean
    onMerge(branchName: string): void
    onSquash(branchName: string): void
    onRebase(branchName: string): void
    // Shows the current branch compared with `branchName` in History.
    onCompare(branchName: string): void
}

// Merging, rebasing and squashing need a checked-out branch with commits, and nothing else running.
export function isJoinDisabled(menu: BranchJoinMenu): boolean {
    return menu.isRunning || menu.currentBranchName === null || !menu.hasCommits
}

// The current branch's own row gets none. Compare is greyed out only while the current branch has no commits.
export function branchJoinMenuItems(branchName: string, menu: BranchJoinMenu): PopupMenuItem[] {
    if (branchName === menu.currentBranchName) return []
    const currentName = currentBranchLabel(menu.currentBranchName)
    const disabled = isJoinDisabled(menu)
    return [
        {
            label: `Merge into ${currentName}…`,
            icon: GitMerge,
            preview: null,
            disabled,
            onSelect: () => menu.onMerge(branchName)
        },
        {
            label: `Rebase ${currentName} onto ${branchName}`,
            icon: ArrowUpToLine,
            preview: rebasePreview(branchName, currentName),
            disabled,
            onSelect: () => menu.onRebase(branchName)
        },
        {
            label: `Squash into ${currentName}`,
            icon: Combine,
            preview: squashPreview(branchName, currentName),
            disabled,
            onSelect: () => menu.onSquash(branchName)
        },
        {
            label: `Compare with ${currentName}`,
            icon: GitCompare,
            preview: null,
            disabled: !menu.hasCommits,
            onSelect: () => menu.onCompare(branchName)
        }
    ]
}
