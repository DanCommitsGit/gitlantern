import type { CommandRecord } from '../../shared/command-record'
import type { CommitRequest } from '../../shared/commit-options'
import type { BisectStep, ContinueResult } from '../../shared/gitlantern-api'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { STASH_CONFLICT_WARNING } from './rewrite-text'
import type { CommitMessage } from './use-amend'

export function warnAboutStashConflict(): void {
    raiseNotification('warning', STASH_CONFLICT_WARNING, NOTIFICATION_SOURCES.commitActions)
}

export type RunCommand = (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>

// `isShown` is true when the screen already shows why git stopped, as it does for new conflicts.
function reportOutcome(record: CommandRecord | null, isShown: boolean): void {
    if (record === null) return
    if (record.exitCode === 0 || isShown) resolveNotifications(NOTIFICATION_SOURCES.conflicts)
    else
        raiseNotification(
            'error',
            record.output || `${record.typedCommand} failed`,
            NOTIFICATION_SOURCES.conflicts
        )
}

async function resumeOperation(runCommand: RunCommand, resume: () => Promise<ContinueResult>): Promise<void> {
    let hasNewConflicts = false
    let hasStashConflict = false
    let isAtCommand = false
    const record = await runCommand(async () => {
        const result = await resume()
        hasNewConflicts = result.hasNewConflicts
        isAtCommand = result.isAtCommand === true
        hasStashConflict = result.hasStashConflict
        return result.record
    })
    reportOutcome(record, hasNewConflicts || isAtCommand)
    if (hasStashConflict) warnAboutStashConflict()
}

export async function runCommandAgain(runCommand: RunCommand, command: string): Promise<void> {
    await resumeOperation(runCommand, () => window.api.runCommandAgain(command))
}

export async function continueOperation(runCommand: RunCommand, message: CommitMessage): Promise<void> {
    await resumeOperation(runCommand, () =>
        window.api.continueOperation(message.summary.trim(), message.description)
    )
}

export interface AmendOutcome {
    // Git's message when the amend failed, or null.
    failureMessage: string | null
}

/** Resolves with null when an error stopped the step, which runCommand has reported. */
export async function amendAndContinue(
    runCommand: RunCommand,
    onRecord: (record: CommandRecord) => void,
    request: CommitRequest
): Promise<AmendOutcome | null> {
    let failureMessage: string | null = null
    let hasNewConflicts = false
    let hasStashConflict = false
    let isAmended = false
    let isAtCommand = false
    const record = await runCommand(async () => {
        const result = await window.api.amendAndContinue(request)
        isAmended = result.isAmended
        if (!result.isAmended) failureMessage = result.record.output
        hasNewConflicts = result.hasNewConflicts
        hasStashConflict = result.hasStashConflict
        isAtCommand = result.isAtCommand === true
        // runCommand adds only the record it gets back to the command history.
        if (result.amendRecord !== null) onRecord(result.amendRecord)
        return result.record
    })
    if (record === null) return null
    // A failed amend is shown in the commit form, as a failed commit is.
    if (isAmended) reportOutcome(record, hasNewConflicts || isAtCommand)
    if (hasStashConflict) warnAboutStashConflict()
    return { failureMessage }
}

export async function skipOperation(runCommand: RunCommand): Promise<void> {
    await resumeOperation(runCommand, () => window.api.skipOperation())
}

export async function bisectStep(runCommand: RunCommand, step: BisectStep): Promise<void> {
    const record = await runCommand(() => window.api.bisectStep(step))
    // git exits with 2 when only skipped commits are left, which the banner says.
    reportOutcome(record, record?.exitCode === 2)
}

export async function abortOperation(runCommand: RunCommand): Promise<void> {
    reportOutcome(await runCommand(() => window.api.abortOperation()), false)
}
