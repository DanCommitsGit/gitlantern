import { fetchAction, pullAction, pushAction, type PublishTarget } from '../../shared/git-actions'
import type { PullBehavior } from '../../shared/settings'
import { previewAction, type CommandPreview } from './command-preview'

export function fetchPreview(): CommandPreview {
    return previewAction(fetchAction(), 'Downloads new commits from every remote and changes no files')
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

export function pushPreview(publishTarget: PublishTarget | null): CommandPreview {
    return previewAction(
        pushAction(publishTarget),
        publishTarget === null
            ? 'Uploads your new commits to the remote'
            : 'Uploads this branch to the remote and links them, so Pull and Push use it from now on'
    )
}
