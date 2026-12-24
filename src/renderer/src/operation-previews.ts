import { abortOperationAction, continueOperationAction, skipOperationAction } from '../../shared/git-actions'
import type { Operation } from '../../shared/repository-types'
import { previewAction, type CommandPreview } from './command-preview'
import { shortCommand } from './command-stop-text'
import { skipText } from './operation-text'
import { EDIT_LIST_COMMAND, OPEN_REMAINING_EXPLANATION } from './remaining-commits-text'

export function continuePreview(operation: Operation): CommandPreview {
    return previewAction(
        continueOperationAction(operation.kind),
        operation.pause === undefined
            ? `Commits with the message in the commit form and continues the ${operation.kind}`
            : `Continues the ${operation.kind}`
    )
}

export function skipPreview(shortHash: string, operation: Operation): CommandPreview {
    return previewAction(skipOperationAction(), skipText(shortHash, operation).hover)
}

export function abortOperationPreview(operation: Operation): CommandPreview {
    return previewAction(
        abortOperationAction(operation.kind),
        `Stops the ${operation.kind} and puts everything back as it was before`
    )
}

export const REMAINING_COMMITS_PREVIEW: CommandPreview = {
    typedCommand: EDIT_LIST_COMMAND,
    explanation: OPEN_REMAINING_EXPLANATION
}

export function runAgainPreview(command: string): CommandPreview {
    return {
        typedCommand: 'git rebase --continue',
        explanation: `Runs ${shortCommand(command)} again, then continues the rebase`
    }
}

// What someone would press in a terminal.
export const STOP_PREVIEW: CommandPreview = {
    typedCommand: 'Ctrl+C',
    explanation: 'Ends the command, so the rebase stops there'
}
