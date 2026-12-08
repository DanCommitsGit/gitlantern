import { editRemoteActions, fetchRemoteAction, removeRemoteAction } from '../../shared/git-actions'
import type { Remote } from '../../shared/repository-types'
import { previewAction, previewActions, type CommandPreview } from './command-preview'

export function fetchRemotePreview(remoteName: string): CommandPreview {
    return previewAction(
        fetchRemoteAction(remoteName),
        `Downloads new commits, branches and tags from ${remoteName}`
    )
}

export function removeRemotePreview(remoteName: string): CommandPreview {
    return previewAction(
        removeRemoteAction(remoteName),
        `Removes ${remoteName} and deletes its remote-tracking branches on this computer`
    )
}

// For the Edit… item, before a new name or URL is typed.
export function editRemotePreview(remote: Remote): CommandPreview {
    return previewActions(
        editRemoteActions(remote, '<new-name>', '<new-url>'),
        `Changes the name or URL of ${remote.name}`
    )
}
