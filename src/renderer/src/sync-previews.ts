import {
    fetchAction,
    fetchRemoteAction,
    pullAction,
    pushAction,
    type PublishTarget,
    type PullMode
} from '../../shared/git-actions'
import { pullActionOf } from '../../shared/pull-target'
import { defaultPushRemoteOf, pushActionOf } from '../../shared/publish-target'
import type { RepositoryStatus } from '../../shared/repository-types'
import type { PullBehavior } from '../../shared/settings'
import { previewAction, type CommandPreview } from './command-preview'

export function fetchPreview(): CommandPreview {
    return previewAction(fetchAction(), 'Downloads new commits from every remote and changes no files')
}

export function fetchFromRemotePreview(remote: string): CommandPreview {
    return previewAction(
        fetchRemoteAction(remote),
        `Downloads new commits from ${remote} and changes no files`
    )
}

const PULL_EXPLANATIONS = {
    merge: 'Brings new commits from the remote into this branch, with a merge commit when both sides have changes',
    rebase: 'Brings new commits from the remote into this branch, and puts your new commits after them'
}

// With fast-forward-or-ask on a diverged branch, a dialog chooses the pull mode, so only the bare "git pull" is shown.
export function pullPreview(isDiverged: boolean, pullBehavior: PullBehavior): CommandPreview {
    if (pullBehavior !== 'fast-forward-or-ask') {
        return previewAction(pullAction(pullBehavior), PULL_EXPLANATIONS[pullBehavior])
    }
    return isDiverged
        ? {
              typedCommand: 'git pull',
              explanation: 'Brings the remote branch into this one, by merge or by rebase'
          }
        : previewAction(
              pullAction('fast-forward-only'),
              'Brings new commits from the remote into this branch'
          )
}

// The pull of the current branch from another remote than its upstream's.
export function pullFromRemotePreview(
    status: RepositoryStatus,
    mode: PullMode,
    remote: string
): CommandPreview {
    return previewAction(
        pullActionOf(status, mode, remote),
        `Brings ${remote}'s branch of the same name into this one once, and keeps the upstream`
    )
}

export function pushPreview(publishTarget: PublishTarget | null): CommandPreview {
    return previewAction(
        pushAction(publishTarget),
        publishTarget === null
            ? 'Uploads your new commits to the remote'
            : 'Uploads this branch to the remote and makes that copy the one Pull and Push use from now on'
    )
}

// The push of the current branch to a chosen remote.
export function pushToRemotePreview(status: RepositoryStatus, remote: string): CommandPreview {
    const action = pushActionOf(status, remote)
    if (status.upstream === null) {
        return previewAction(
            action,
            `Uploads this branch to ${remote} and makes that copy the one Pull and Push use from now on`
        )
    }
    return previewAction(
        action,
        remote === defaultPushRemoteOf(status)
            ? `Uploads your new commits to ${remote}`
            : `Uploads this branch to ${remote} once and changes no settings`
    )
}
