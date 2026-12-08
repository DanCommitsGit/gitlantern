import {
    abortBranchJoinAction,
    branchJoinAction,
    type BranchJoin,
    type BranchJoinRequest
} from '../../shared/git-actions'
import { previewAction, type CommandPreview } from './command-preview'

export function rebasePreview(branchName: string, currentName: string): CommandPreview {
    return previewAction(
        branchJoinAction({ join: 'rebase', branchName }),
        `Moves ${currentName}'s own commits so they come after ${branchName}'s`
    )
}

export function squashPreview(branchName: string, currentName: string): CommandPreview {
    return previewAction(
        branchJoinAction({ join: 'squash', branchName }),
        `Stages everything ${branchName} changed, for one commit on ${currentName}`
    )
}

export function mergePreview(
    request: Extract<BranchJoinRequest, { join: 'merge' }>,
    currentName: string
): CommandPreview {
    return previewAction(
        branchJoinAction(request),
        request.message === null
            ? `Moves ${currentName} forward to ${request.branchName}`
            : `Makes a merge commit on ${currentName} that joins ${request.branchName}'s commits`
    )
}

const ABORT_EXPLANATIONS: Record<BranchJoin, string> = {
    merge: 'Stops the merge and puts your branch and files back as they were before it',
    squash: 'Stops the squash and puts your files back as they were before it',
    rebase: 'Stops the rebase and puts your branch and files back as they were before it'
}

export function abortPreview(join: BranchJoin): CommandPreview {
    return previewAction(abortBranchJoinAction(join), ABORT_EXPLANATIONS[join])
}
