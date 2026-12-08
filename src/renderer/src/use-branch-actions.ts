import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface BranchDialog {
    kind: 'create-from' | 'rename'
    // The branch the dialog is for: the one to create from, or the one to rename.
    branchName: string
}

export interface BranchActions {
    // Null when no branch dialog is open.
    dialog: BranchDialog | null
    openDialog(dialog: BranchDialog): void
    closeDialog(): void
    createBranchFrom(branchName: string, startBranchName: string): void
    renameBranch(branchName: string, newName: string): void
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
    const [dialog, setDialog] = useState<BranchDialog | null>(null)

    async function runOne(command: () => Promise<CommandRecord>): Promise<void> {
        setDialog(null)
        const record = await runCommand(command)
        if (record !== null) reportOutcome(record)
    }

    return {
        dialog,
        openDialog: setDialog,
        closeDialog: () => setDialog(null),
        createBranchFrom: (branchName, startBranchName) =>
            void runOne(() => window.api.createBranchFrom(branchName, startBranchName)),
        renameBranch: (branchName, newName) => void runOne(() => window.api.renameBranch(branchName, newName))
    }
}
