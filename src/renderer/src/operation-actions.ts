import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { STASH_CONFLICT_WARNING } from './rewrite-text'
import type { CommitMessage } from './use-amend'

export function warnAboutStashConflict(): void {
    raiseNotification('warning', STASH_CONFLICT_WARNING, NOTIFICATION_SOURCES.commitActions)
}

type RunCommand = (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>

function reportOutcome(record: CommandRecord | null, hasNewConflicts: boolean): void {
    if (record === null) return
    if (record.exitCode === 0 || hasNewConflicts) resolveNotifications(NOTIFICATION_SOURCES.conflicts)
    else
        raiseNotification(
            'error',
            record.output || `${record.typedCommand} failed`,
            NOTIFICATION_SOURCES.conflicts
        )
}

export async function continueOperation(runCommand: RunCommand, message: CommitMessage): Promise<void> {
    let hasNewConflicts = false
    let hasStashConflict = false
    const record = await runCommand(async () => {
        const result = await window.api.continueOperation(message.summary.trim(), message.description)
        hasNewConflicts = result.hasNewConflicts
        hasStashConflict = result.hasStashConflict
        return result.record
    })
    reportOutcome(record, hasNewConflicts)
    if (hasStashConflict) warnAboutStashConflict()
}

export async function abortOperation(runCommand: RunCommand): Promise<void> {
    reportOutcome(await runCommand(() => window.api.abortOperation()), false)
}
