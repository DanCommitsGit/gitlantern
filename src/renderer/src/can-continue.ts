import type { RepositoryStatus } from '../../shared/repository-types'
import { hasUnstagedTrackedChanges } from './changed-files'
import type { CommitMessage } from './use-amend'

// Whether the form holds typed text that continuing at a pause would leave behind.
export function hasUncommittedMessage(message: CommitMessage, headMessage: CommitMessage): boolean {
    const summary = message.summary.trim()
    const description = message.description.trim()
    if (summary === '' && description === '') return false
    return summary !== headMessage.summary.trim() || description !== headMessage.description.trim()
}

/** Whether Continue is on for the stopped operation. */
export function canContinue(status: RepositoryStatus, message: CommitMessage): boolean {
    if (status.operation?.running !== undefined) return false
    const pause = status.operation?.pause
    if (pause === undefined) {
        const hasConflicts = status.unstaged.some((change) => change.status === 'U')
        return !hasConflicts && message.summary.trim() !== ''
    }
    return (
        status.staged.length === 0 &&
        !hasUnstagedTrackedChanges(status.unstaged) &&
        !hasUncommittedMessage(message, pause.headMessage)
    )
}
