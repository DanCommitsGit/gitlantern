import { isJoinDisabled } from './branch-join-menu'
import { shortBranchName } from './branch-join-text'
import type { BranchMenu } from './branch-menu-items'
import type { SwitcherPurpose } from './branch-switcher-items'
import { useMenuCommand, useMenuLabel } from './use-menu-command'

interface BranchMenuCommandsOptions {
    // Null until the repository's status has been read.
    branchMenu: BranchMenu | null
    // Set while a typed command or a stopped operation's command runs.
    isRunningCommand: boolean
    openBranchList(purpose: SwitcherPurpose): void
}

/** The Branch menu's items that act on a branch picked in the switcher. */
export function useBranchMenuCommands({
    branchMenu,
    isRunningCommand,
    openBranchList
}: BranchMenuCommandsOptions): void {
    const currentName = branchMenu?.currentBranchName ?? null
    const localNames = branchMenu?.branches.map((branch) => branch.name) ?? []
    const hasOtherLocalBranch = localNames.some((name) => name !== currentName)
    const hasOtherBranch =
        hasOtherLocalBranch || (branchMenu?.remotes.some((remote) => remote.branches.length > 0) ?? false)
    const canJoin = branchMenu !== null && !isJoinDisabled(branchMenu) && hasOtherBranch && !isRunningCommand
    const canCompare = branchMenu !== null && branchMenu.hasCommits && hasOtherBranch

    useMenuCommand('renameBranch', localNames.length > 0 ? () => openBranchList('rename') : null)
    useMenuCommand('deleteBranch', hasOtherLocalBranch ? () => openBranchList('delete') : null)
    useMenuCommand('mergeBranch', canJoin ? () => openBranchList('merge') : null)
    useMenuCommand('squashBranch', canJoin ? () => openBranchList('squash') : null)
    useMenuCommand('rebaseBranch', canJoin ? () => openBranchList('rebase') : null)
    useMenuCommand('compareBranch', canCompare ? () => openBranchList('compare') : null)

    // With no branch checked out, the items keep their own names.
    const shownName = currentName === null ? null : shortBranchName(currentName)
    useMenuLabel('mergeBranch', shownName && `Merge into ${shownName}…`)
    useMenuLabel('squashBranch', shownName && `Squash into ${shownName}…`)
    useMenuLabel('rebaseBranch', shownName && `Rebase ${shownName}…`)
    useMenuLabel('compareBranch', shownName && `Compare ${shownName}…`)
}
