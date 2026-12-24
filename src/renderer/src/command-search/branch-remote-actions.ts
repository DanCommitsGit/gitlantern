import { pullFromMenuItems, pushRemoteMenuItems } from '../branch-sync-menu'
import type { BranchMenu } from '../branch-menu-items'
import type { PopupMenuItem } from '../popup-menu-item'
import { menuItemChoice } from './menu-item-choice'
import type { ChoiceAction, SearchAction } from './search-action'
import { stepActions } from './step-action'

const HEADING = 'Repository'

/** The rows that change where the current branch pushes and pulls, which show with two or more remotes. */
export function branchRemoteActions(menu: BranchMenu, lockReason: string | null): SearchAction[] {
    const branch = menu.branches.find((candidate) => candidate.name === menu.currentBranchName)
    if (branch === undefined || menu.remotes.length < 2) return []
    const { name } = branch

    // The ticked remote is left out, because choosing it changes nothing.
    const choicesOf = (
        id: string,
        items: PopupMenuItem[],
        directLabel: (target: string) => string
    ): ChoiceAction[] =>
        items
            .filter((item) => !item.isChecked)
            .map((item) =>
                menuItemChoice(
                    item,
                    {
                        id: `${id}:${item.label}`,
                        label: item.label,
                        directLabel: directLabel(item.label),
                        names: [item.label],
                        heading: HEADING
                    },
                    lockReason
                )
            )

    const pushChoices = choicesOf(
        'change-push-remote',
        pushRemoteMenuItems(
            name,
            menu.remotes.map((remote) => remote.name),
            branch.pushRemote,
            menu.onSetPushRemote
        ),
        (remote) => `Change where ${name} pushes to ${remote}`
    )
    const allBranches: ChoiceAction = {
        id: 'push-remote-for-all-branches',
        label: 'Push remote for all branches…',
        directLabel: 'Push remote for all branches…',
        names: [],
        heading: HEADING,
        preview: null,
        explanation: 'Opens the Git setting for where every branch pushes',
        onSelect: () => menu.onOpenGitSetting('remote.pushDefault')
    }
    const pullChoices = choicesOf(
        'change-upstream',
        pullFromMenuItems(name, branch.upstream, menu.remotes, menu.onSetUpstream),
        (upstream) => `Make ${name} pull from ${upstream}`
    )

    return [
        ...stepActions(
            {
                id: 'change-push-remote',
                label: `Change where ${name} pushes…`,
                heading: HEADING,
                explanation: `Sets the remote a plain push of ${name} goes to`,
                choicePlaceholder: `Remote for ${name} to push to`,
                searchWords: ['git push', 'git config'],
                contextName: name
            },
            [...pushChoices, allBranches]
        ),
        ...stepActions(
            {
                id: 'change-upstream',
                label: `Change where ${name} pulls from…`,
                heading: HEADING,
                explanation: `Sets the remote branch ${name} pulls from`,
                choicePlaceholder: `Remote branch for ${name} to pull from`,
                searchWords: ['git pull', 'git branch --set-upstream-to', 'upstream'],
                contextName: name
            },
            pullChoices
        )
    ]
}
