import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { BranchAtRequest } from '../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface CommitActions {
    // True while a command from the commit menu runs.
    isRunning: boolean
    // The commit the Create branch dialog is open for, or null when it's closed.
    createBranchCommitHash: string | null
    openCreateBranch(commitHash: string): void
    closeCreateBranch(): void
    // Closes the dialog and runs the command. A failure is reported as a notification.
    createBranch(request: BranchAtRequest): void
}

function reportOutcome(record: CommandRecord): void {
    if (record.exitCode === 0) resolveNotifications(NOTIFICATION_SOURCES.commitActions)
    else
        raiseNotification(
            'error',
            record.output || `${record.typedCommand} failed`,
            NOTIFICATION_SOURCES.commitActions
        )
}

export function useCommitActions(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>
): CommitActions {
    const [isRunning, setIsRunning] = useState(false)
    const [createBranchCommitHash, setCreateBranchCommitHash] = useState<string | null>(null)

    async function run(command: () => Promise<CommandRecord>): Promise<void> {
        setCreateBranchCommitHash(null)
        setIsRunning(true)
        try {
            const record = await runCommand(command)
            if (record !== null) reportOutcome(record)
        } finally {
            setIsRunning(false)
        }
    }

    return {
        isRunning,
        createBranchCommitHash,
        openCreateBranch: setCreateBranchCommitHash,
        closeCreateBranch: () => setCreateBranchCommitHash(null),
        createBranch: (request) => void run(() => window.api.createBranchAt(request))
    }
}
