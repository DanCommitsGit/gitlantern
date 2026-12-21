import {
    editRemoteActions,
    fetchRemoteAction,
    removeRemoteAction,
    setConfigAction,
    unsetConfigAction
} from '../../shared/git-actions'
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

// For the item that makes every branch without its own setting push to the remote, or removes that setting.
export function pushAllBranchesPreview(remoteName: string, isChecked: boolean): CommandPreview {
    return isChecked
        ? previewAction(
              unsetConfigAction('remote.pushDefault'),
              `Removes the setting that makes a plain push of every branch without its own setting go to ${remoteName}`
          )
        : previewAction(
              setConfigAction('remote.pushDefault', remoteName),
              `Makes a plain push of every branch without its own setting go to ${remoteName}`
          )
}
