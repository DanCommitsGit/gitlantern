import type { RepositoryStatus } from '../../../shared/repository-types'
import type { CommandPreview } from '../command-preview'
import { lockReasonOf } from '../repository-lock'
import {
    fetchFromRemotePreview,
    pullFromRemotePreview,
    pushPreview,
    pushToRemotePreview
} from '../sync-previews'
import type { SyncState } from '../sync-state'
import type { MenuDetails } from './menu-actions'
import type { ChoiceAction, SearchAction } from './search-action'
import { stepActions } from './step-action'

const HEADING = 'Repository'

/** What Search commands adds to the Push menu item. Typing "force push" finds Push only while Push asks how to push. */
export function pushDetails(sync: SyncState, upstream: string | null): MenuDetails {
    const preview = pushPreview(sync.publishTarget)
    const details: MenuDetails = { preview, ownName: sync.pushRemote }
    if (!sync.isDiverged || sync.isSplit) return details
    return {
        ...details,
        preview: {
            ...preview,
            explanation: `Asks first, because ${upstream} has commits this branch doesn't`
        },
        searchWords: ['git push --force', 'git push -f', 'git push --force-with-lease', 'force push']
    }
}

interface SyncActionsState {
    status: RepositoryStatus
    sync: SyncState
    canFetch: boolean
    canPull: boolean
    canPush: boolean
    lockReason: string | null
    fetchFrom(remote: string): void
    pullFrom(remote: string): void
    pushTo(remote: string): void
}

/** The rows of the arrow menus beside Fetch, Pull and Push, which show with two or more remotes. */
export function syncSearchActions({
    status,
    sync,
    canFetch,
    canPull,
    canPush,
    lockReason,
    fetchFrom,
    pullFrom,
    pushTo
}: SyncActionsState): SearchAction[] {
    if (status.remotes.length < 2) return []

    function choices(
        id: string,
        remotes: string[],
        directLabel: (remote: string) => string,
        preview: (remote: string) => CommandPreview,
        isDisabled: boolean,
        run: (remote: string) => void
    ): ChoiceAction[] {
        return remotes.map((remote) => {
            const shown = preview(remote)
            const note = lockReasonOf(lockReason, shown.typedCommand)
            return {
                id: `${id}:${remote}`,
                label: remote,
                directLabel: directLabel(remote),
                names: [remote],
                heading: HEADING,
                preview: shown,
                disabled: isDisabled || note !== null,
                note: note ?? undefined,
                onSelect: () => run(remote)
            }
        })
    }

    // A detached HEAD has no branch to pull into or push.
    const branchRemotes = status.branchName === null ? [] : status.remotes
    const step = (
        id: string,
        label: string,
        choicePlaceholder: string,
        explanation: string,
        searchWords: string[],
        list: ChoiceAction[],
        isDefaultForName?: boolean
    ): SearchAction[] =>
        stepActions(
            {
                id,
                label,
                heading: HEADING,
                choicePlaceholder,
                explanation,
                searchWords,
                isDefaultForName,
                contextName: status.branchName,
                disabled: list.every((choice) => choice.disabled),
                note: lockReason ?? undefined
            },
            list
        )

    return [
        ...step(
            'fetch-from',
            'Fetch from…',
            'Remote to fetch from',
            'Downloads new commits from one remote and changes no files',
            ['git fetch'],
            choices(
                'fetch-from',
                status.remotes,
                (remote) => `Fetch from ${remote}`,
                fetchFromRemotePreview,
                !canFetch,
                fetchFrom
            ),
            true
        ),
        ...step(
            'pull-from',
            'Pull once from…',
            'Remote to pull from',
            'Brings in the same branch from another remote, once',
            ['git pull'],
            choices(
                'pull-from',
                branchRemotes.filter((remote) => remote !== sync.pullRemote),
                (remote) => `Pull once from ${remote}`,
                (remote) => pullFromRemotePreview(status, remote),
                !canPull,
                pullFrom
            )
        ),
        ...step(
            'push-to',
            'Push once to…',
            'Remote to push to',
            'Uploads this branch to another remote, once',
            ['git push'],
            choices(
                'push-to',
                branchRemotes.filter((remote) => remote !== sync.pushRemote),
                (remote) => `Push once to ${remote}`,
                (remote) => pushToRemotePreview(status, remote),
                !canPush,
                pushTo
            )
        )
    ]
}
