import type { Remote } from '../../../shared/repository-types'
import type { RemoteUrlRule } from '../../../shared/settings'
import { remoteItems, type RemoteItems } from '../remote-menu-items'
import { remoteWebPage } from '../remote-urls/web-page'
import { menuItemChoice } from './menu-item-choice'
import type { SearchAction } from './search-action'
import { stepActions } from './step-action'

const HEADING = 'Repository'

export interface RemoteActionsState {
    remotes: Remote[]
    urlRules: readonly RemoteUrlRule[]
    isRunning: boolean
    lockReason: string | null
    fetch(remoteName: string): void
    openEdit(remote: Remote): void
    openRemove(remote: Remote): void
}

export function remoteSearchActions(state: RemoteActionsState): SearchAction[] {
    const { remotes, isRunning, lockReason } = state

    function step(
        id: string,
        label: string,
        placeholder: string,
        explanation: string,
        searchWords: string[],
        directLabel: (remoteName: string) => string,
        key: keyof RemoteItems
    ): SearchAction[] {
        const choices = remotes.map((remote) => {
            const items = remoteItems(remote, {
                isRunning,
                webPage: remoteWebPage(remote, state.urlRules),
                onFetch: () => state.fetch(remote.name),
                onEdit: () => state.openEdit(remote),
                onRemove: () => state.openRemove(remote)
            })
            return menuItemChoice(
                items[key],
                {
                    id: `${id}:${remote.name}`,
                    label: remote.name,
                    directLabel: directLabel(remote.name),
                    names: [remote.name],
                    heading: HEADING
                },
                lockReason
            )
        })
        return stepActions(
            {
                id,
                label,
                heading: HEADING,
                explanation,
                choicePlaceholder: placeholder,
                searchWords,
                disabled: choices.every((choice) => choice.disabled),
                note: lockReason ?? undefined
            },
            choices
        )
    }

    return [
        ...step(
            'view-remote',
            'View a remote on the web…',
            'Remote to view',
            "Opens a remote's web page in your browser",
            ['open in browser', 'website'],
            (name) => `View ${name} on the web`,
            'viewOnWeb'
        ),
        ...step(
            'edit-remote',
            'Edit a remote…',
            'Remote to edit',
            "Changes a remote's name or URL",
            ['git remote rename', 'git remote set-url'],
            (name) => `Edit ${name}…`,
            'edit'
        ),
        ...step(
            'remove-remote',
            'Remove a remote…',
            'Remote to remove',
            'Removes a remote, after asking',
            ['git remote remove', 'git remote rm'],
            (name) => `Remove ${name}…`,
            'remove'
        )
    ]
}
