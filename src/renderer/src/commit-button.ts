import { isDryRun, type CommitRequest } from '../../shared/commit-options'
import { amendAndContinueActions, commitAction, continueOperationAction } from '../../shared/git-actions'
import type { Operation } from '../../shared/repository-types'
import { shortHashOf } from '../../shared/short-hash'
import type { FixupTarget } from './commit-form-request'
import { previewAction, previewActions, type CommandPreview } from './command-preview'

export interface CommitButtonState {
    operation: Operation | null
    request: CommitRequest
    branchName: string | null
    fixup: FixupTarget | null
    // The short hash of the commit being amended, once it has been read.
    amendedHash: string | null
    stagedCount: number
    // The checkbox list has no Staged list, so the button says how many files go in.
    isCountingFiles: boolean
    conflictCount: number
    hasUnstagedTrackedChanges: boolean
    canCommit: boolean
    hasSomethingToCommit: boolean
    needsSummary: boolean
}

export interface CommitButton {
    // What pressing the button does.
    kind: 'commit' | 'amend-and-continue' | 'continue'
    label: string
    preview: CommandPreview
    isDisabled: boolean
    // What the line under the button asks for, or null when it names the author.
    hint: string | null
}

function commitButtonLabel(branchName: string | null, fileCount: number): string {
    const files = fileCount === 0 ? '' : ` ${fileCount} ${fileCount === 1 ? 'file' : 'files'}`
    return branchName === null ? `Commit${files}` : `Commit${files} to ${branchName}`
}

function commitHint({ hasSomethingToCommit, needsSummary }: CommitButtonState): string | null {
    if (!hasSomethingToCommit) return 'Stage a file to commit it.'
    return needsSummary ? 'Write a summary to commit.' : null
}

function commitPreview({ request, fixup }: CommitButtonState): CommandPreview {
    return previewAction(
        commitAction(request),
        fixup !== null
            ? `Saves the staged changes as a commit for ${shortHashOf(fixup.commitHash)}, to fold in later with git rebase --autosquash`
            : request.amend
              ? 'Replaces the last commit with one that has this message and the staged changes'
              : 'Saves the staged changes as a new point in history'
    )
}

export function commitButtonOf(state: CommitButtonState): CommitButton {
    const { operation, request, branchName, fixup, amendedHash, stagedCount, canCommit } = state
    if (operation !== null && operation.pause === undefined) {
        return {
            kind: 'continue',
            label: `Continue ${operation.kind}`,
            preview: previewAction(
                continueOperationAction(operation.kind),
                `Commits with this message and continues the ${operation.kind}`
            ),
            isDisabled: state.conflictCount > 0 || request.summary === '',
            hint: state.conflictCount > 0 ? 'Resolve every conflict to continue.' : null
        }
    }
    const isAmendingAtPause = operation?.pause !== undefined && request.amend
    if (isAmendingAtPause && !state.hasUnstagedTrackedChanges && !isDryRun(request)) {
        return {
            kind: 'amend-and-continue',
            label: 'Amend and continue',
            preview: previewActions(
                amendAndContinueActions(request, stagedCount),
                'Amends the last commit, if anything changed, and continues the rebase'
            ),
            isDisabled: !canCommit,
            hint: commitHint(state)
        }
    }
    const label =
        fixup !== null
            ? `Commit ${fixup.kind}${branchName === null ? '' : ` to ${branchName}`}`
            : request.amend && amendedHash !== null
              ? `Amend ${amendedHash}`
              : commitButtonLabel(branchName, state.isCountingFiles ? stagedCount : 0)
    return {
        kind: 'commit',
        label,
        preview: commitPreview(state),
        isDisabled: !canCommit,
        hint:
            commitHint(state) ??
            (isAmendingAtPause && state.hasUnstagedTrackedChanges
                ? 'Stage or restore every change to continue.'
                : null)
    }
}
