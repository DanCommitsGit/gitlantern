import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface BranchActions {
    // The branch to create from, or null when the Create branch from dialog is closed.
    createFromBranchName: string | null
    openCreateFrom(branchName: string): void
    closeDialog(): void
    createBranchFrom(branchName: string, startBranchName: string): void
}

function reportOutcome(record: CommandRecord): void {
    if (record.exitCode === 0) resolveNotifications(NOTIFICATION_SOURCES.branches)
    else
        raiseNotification(
            'error',
            record.output || `${record.typedCommand} failed`,
            NOTIFICATION_SOURCES.branches
        )
}

export function useBranchActions(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>
): BranchActions {
    const [createFromBranchName, setCreateFromBranchName] = useState<string | null>(null)

    function closeDialog(): void {
        setCreateFromBranchName(null)
    }

    async function runOne(command: () => Promise<CommandRecord>): Promise<void> {
        closeDialog()
        const record = await runCommand(command)
        if (record !== null) reportOutcome(record)
    }

    return {
        createFromBranchName,
        openCreateFrom: setCreateFromBranchName,
        closeDialog,
        createBranchFrom: (branchName, startBranchName) =>
            void runOne(() => window.api.createBranchFrom(branchName, startBranchName))
    }
}
