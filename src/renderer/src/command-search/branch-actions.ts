import type { SwitchTarget } from '../../../shared/git-actions'
import type { Branch, RemoteBranch } from '../../../shared/repository-types'
import { branchJoinItems, isJoinDisabled, type BranchJoinItems } from '../branch-join-menu'
import { currentBranchLabel } from '../branch-join-text'
import { deleteBranchItem, renameBranchItem, switchBranchItem, type BranchMenu } from '../branch-menu-items'
import { createBranchPreview } from '../branch-previews'
import { switcherGroups } from '../branch-switcher-items'
import type { PopupMenuItem } from '../popup-menu-item'
import { lockReasonOf } from '../repository-lock'
import type { MenuDetails } from './menu-actions'
import { menuItemChoice } from './menu-item-choice'
import type { SearchAction } from './search-action'
import { stepActions } from './step-action'

const HEADING = 'Branch'

export interface BranchActionsState {
    menu: BranchMenu
    remoteBranches: RemoteBranch[]
    lockReason: string | null
    compareWith(target: SwitchTarget): void
    createBranch(branchName: string): void
}

// The branches the branch switcher offers, to switch to or to compare with.
function targetsOf(
    { menu, remoteBranches }: BranchActionsState,
    purpose: 'switch' | 'compare'
): SwitchTarget[] {
    return switcherGroups('', menu.branches, remoteBranches, menu.currentBranchName, purpose)
        .flatMap((group) => group.items)
        .flatMap((item) => (item.kind === 'switch' ? [item.target] : []))
}

const kindOf = (target: SwitchTarget): string => (target.isRemote ? 'remote' : 'local')

/** What Search commands adds to the Switch branch… menu item. */
export function switchDetails(state: BranchActionsState): MenuDetails {
    return {
        isDefaultForName: true,
        choices: targetsOf(state, 'switch').map((target) =>
            menuItemChoice(
                switchBranchItem(target, state.menu),
                {
                    id: `switch-${kindOf(target)}:${target.name}`,
                    label: target.name,
                    directLabel: `Switch to ${target.name}`,
                    names: [target.name],
                    heading: HEADING
                },
                state.lockReason
            )
        )
    }
}

interface BranchStep {
    id: string
    label: string
    placeholder: string
    searchWords: string[]
    explanation: string
    disabled: boolean
}

export function branchSearchActions(state: BranchActionsState): SearchAction[] {
    const { menu, lockReason, compareWith, createBranch } = state
    const currentName = currentBranchLabel(menu.currentBranchName)
    const joinTargets = targetsOf(state, 'compare')
    const newestFirst = (first: Branch, second: Branch): number => second.committedAt - first.committedAt
    const localTargets = menu.branches
        .toSorted(newestFirst)
        .map((branch) => ({ name: branch.name, isRemote: false }))

    function step(
        { id, label, placeholder, searchWords, explanation, disabled }: BranchStep,
        targets: SwitchTarget[],
        directLabel: (branchName: string) => string,
        itemOf: (target: SwitchTarget) => PopupMenuItem
    ): SearchAction[] {
        const choices = targets.map((target) =>
            menuItemChoice(
                itemOf(target),
                {
                    id: `${id}-${kindOf(target)}:${target.name}`,
                    label: target.name,
                    directLabel: directLabel(target.name),
                    names: [target.name],
                    heading: HEADING,
                    explanation
                },
                lockReason
            )
        )
        return stepActions(
            {
                id,
                label,
                heading: HEADING,
                explanation,
                choicePlaceholder: placeholder,
                choicesAreBranches: true,
                searchWords,
                contextName: menu.currentBranchName,
                disabled
            },
            choices
        )
    }

    const joinItem =
        (join: keyof BranchJoinItems) =>
        (target: SwitchTarget): PopupMenuItem =>
            branchJoinItems(target.name, menu)[join]

    return [
        ...step(
            {
                id: 'merge-branch',
                label: `Merge a branch into ${currentName}…`,
                placeholder: `Branch to merge into ${currentName}`,
                searchWords: ['git merge'],
                explanation: `Brings another branch's commits into ${currentName}, after asking how`,
                disabled: isJoinDisabled(menu)
            },
            joinTargets,
            (name) => `Merge ${name} into ${currentName}…`,
            joinItem('merge')
        ),
        ...step(
            {
                id: 'rebase-branch',
                label: `Rebase ${currentName} onto a branch…`,
                placeholder: `Branch to rebase ${currentName} onto`,
                searchWords: ['git rebase'],
                explanation: `Moves ${currentName}'s own commits after another branch's`,
                disabled: isJoinDisabled(menu)
            },
            joinTargets,
            (name) => `Rebase ${currentName} onto ${name}`,
            joinItem('rebase')
        ),
        ...step(
            {
                id: 'squash-branch',
                label: `Squash a branch into ${currentName}…`,
                placeholder: `Branch to squash into ${currentName}`,
                searchWords: ['git merge --squash'],
                explanation: `Stages everything another branch changed, for one commit on ${currentName}`,
                disabled: isJoinDisabled(menu)
            },
            joinTargets,
            (name) => `Squash ${name} into ${currentName}`,
            joinItem('squash')
        ),
        ...step(
            {
                id: 'compare-branch',
                label: `Compare ${currentName} with a branch…`,
                placeholder: `Branch to compare ${currentName} with`,
                searchWords: ['git diff', 'git log'],
                explanation: 'Shows the commits and files that differ',
                disabled: !menu.hasCommits
            },
            joinTargets,
            (name) => `Compare ${currentName} with ${name}`,
            (target) => ({ ...joinItem('compare')(target), onSelect: () => compareWith(target) })
        ),
        ...step(
            {
                id: 'rename-branch',
                label: 'Rename a branch…',
                placeholder: 'Branch to rename',
                searchWords: ['git branch -m'],
                explanation: 'Gives a branch another name, after asking for the name',
                disabled: false
            },
            localTargets,
            (name) => `Rename ${name}…`,
            (target) => renameBranchItem(target.name, menu)
        ),
        ...step(
            {
                id: 'delete-branch',
                label: 'Delete a branch…',
                placeholder: 'Branch to delete',
                searchWords: ['git branch -d', 'git branch -D'],
                explanation: 'Deletes a branch, after asking',
                disabled: false
            },
            localTargets,
            (name) => `Delete ${name}…`,
            (target) => deleteBranchItem(target.name, menu)
        ),
        createBranchAction(menu, lockReason, createBranch)
    ]
}

// The branch switcher's create row, for a name typed after a command.
function createBranchAction(
    menu: BranchMenu,
    lockReason: string | null,
    createBranch: (branchName: string) => void
): SearchAction {
    const rowFor = (branchName: string): SearchAction | null => {
        const isTaken = menu.branches.some((branch) => branch.name === branchName)
        if (branchName.startsWith('-') || isTaken) return null
        const preview = createBranchPreview(branchName)
        const note = lockReasonOf(lockReason, preview.typedCommand)
        return {
            id: `create-branch:${branchName}`,
            label: `Create branch ${branchName}`,
            heading: HEADING,
            preview,
            disabled: menu.isSwitching || note !== null,
            note: note ?? undefined,
            newBranchName: branchName,
            onSelect: () => createBranch(branchName)
        }
    }
    return {
        id: 'create-branch',
        label: 'Create branch',
        heading: HEADING,
        preview: null,
        unlisted: true,
        typedText: {
            commands: ['new branch', 'create branch', 'git branch', 'switch -c', 'checkout -b'],
            rowFor
        }
    }
}
