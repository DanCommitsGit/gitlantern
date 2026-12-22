import {
    abortOperationAction,
    commitReplayAction,
    softResetLastCommitAction,
    splitCommitAction,
    switchAction,
    type CommitReplay
} from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'

export function switchToCommitPreview(commitHash: string): CommandPreview {
    return previewAction(
        switchAction({ name: commitHash, isRemote: false, isCommit: true }),
        "Changes your files to match this commit. You'll be on no branch"
    )
}

const REPLAY_EXPLANATIONS: Record<CommitReplay, string> = {
    'cherry-pick': "Copies this commit's changes onto the current branch as a new commit",
    revert: "Adds a new commit that undoes this commit's changes"
}

export function commitReplayPreview(replay: CommitReplay, commitHash: string): CommandPreview {
    return previewAction(commitReplayAction(replay, commitHash), REPLAY_EXPLANATIONS[replay])
}

const ABORT_REPLAY_EXPLANATIONS: Record<CommitReplay, string> = {
    'cherry-pick': 'Stops the cherry-pick and puts your branch and files back as they were before it',
    revert: 'Stops the revert and puts your branch and files back as they were before it'
}

export function abortReplayPreview(replay: CommitReplay): CommandPreview {
    return previewAction(abortOperationAction(replay), ABORT_REPLAY_EXPLANATIONS[replay])
}

export function softResetLastCommitPreview(): CommandPreview {
    return previewAction(softResetLastCommitAction(), 'Undoes the last commit and keeps its changes staged')
}

export function splitCommitPreview(): CommandPreview {
    return previewAction(
        splitCommitAction(),
        'Takes this commit apart, so you can commit its changes in parts'
    )
}
