import {
    applyStashAction,
    dropAllStashesAction,
    branchFromStashAction,
    dropStashAction,
    popStashAction,
    storeStashAction
} from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'

export function applyStashPreview(index: number, restagesStaged: boolean): CommandPreview {
    return previewAction(
        applyStashAction(index, restagesStaged),
        "Puts this stash's changes back and keeps the stash"
    )
}

export function popStashPreview(index: number, restagesStaged: boolean): CommandPreview {
    return previewAction(
        popStashAction(index, restagesStaged),
        "Puts this stash's changes back and removes the stash"
    )
}

export function dropStashPreview(index: number): CommandPreview {
    return previewAction(dropStashAction(index), 'Deletes this stash and its changes')
}

export function branchFromStashPreview(branchName: string, index: number): CommandPreview {
    return previewAction(
        branchFromStashAction(branchName, index),
        "Makes a branch, puts this stash's changes on it and removes the stash unless there's a conflict"
    )
}

export function putBackStashPreview(hash: string, subject: string): CommandPreview {
    return previewAction(storeStashAction(hash, subject), 'Adds this stash back to your stashes')
}

export function dropAllStashesPreview(): CommandPreview {
    return previewAction(dropAllStashesAction(), 'Deletes every stash')
}
