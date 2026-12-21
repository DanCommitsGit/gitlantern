import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface BranchDialog {
    kind: 'create-from' | 'rename' | 'delete'
    // The branch the dialog is for: the one to create from, rename or delete.
    branchName: string
}

export interface BranchActions {
    // Null when no branch dialog is open.
    dialog: BranchDialog | null
    openDialog(dialog: BranchDialog): void
    closeDialog(): void
    createBranchFrom(branchName: string, startBranchName: string): void
    renameBranch(branchName: string, newName: string): void
    deleteBranch(branchName: string, force: boolean, alsoDeleteRemoteBranch: boolean): void
    // Makes the branch pull from `upstream`, such as origin/main.
    setUpstream(branchName: string, upstream: string): void
    // Makes a plain push of the branch go to the remote.
    setPushRemote(branchName: string, remote: string): void
}

// Reports the first failed record, or clears an earlier failure when every record succeeded.
function reportOutcome(records: CommandRecord[]): void {
    const failed = records.find((record) => record.exitCode !== 0)
    if (failed === undefined) resolveNotifications(NOTIFICATION_SOURCES.branches)
    else
        raiseNotification(
            'error',
            failed.output || `${failed.typedCommand} failed`,
            NOTIFICATION_SOURCES.branches
        )
}

export function useBranchActions(
    runCommand: (command: () => Promise<CommandRecord | null>) => Promise<CommandRecord | null>,
    onRecord: (record: CommandRecord) => void
): BranchActions {
    const [dialog, setDialog] = useState<BranchDialog | null>(null)

    async function runOne(command: () => Promise<CommandRecord>): Promise<void> {
        setDialog(null)
        const record = await runCommand(command)
        if (record !== null) reportOutcome([record])
    }

    // Passes every record but the last to onRecord; runCommand passes the last.
    async function deleteBranch(
        branchName: string,
        force: boolean,
        alsoDeleteRemoteBranch: boolean
    ): Promise<void> {
        let records: CommandRecord[] = []
        setDialog(null)
        await runCommand(async () => {
            records = await window.api.deleteBranch(branchName, force, alsoDeleteRemoteBranch)
            records.slice(0, -1).forEach(onRecord)
            return records[records.length - 1]
        })
        if (records.length > 0) reportOutcome(records)
    }

    // Passes every record but the last to onRecord; runCommand passes the last.
    async function setPushRemote(branchName: string, remote: string): Promise<void> {
        let records: CommandRecord[] = []
        await runCommand(async () => {
            records = await window.api.setPushRemotes({ branch: remote }, branchName)
            records.slice(0, -1).forEach(onRecord)
            return records[records.length - 1] ?? null
        })
        if (records.length > 0) reportOutcome(records)
    }

    return {
        dialog,
        openDialog: setDialog,
        closeDialog: () => setDialog(null),
        createBranchFrom: (branchName, startBranchName) =>
            void runOne(() => window.api.createBranchFrom(branchName, startBranchName)),
        renameBranch: (branchName, newName) =>
            void runOne(() => window.api.renameBranch(branchName, newName)),
        deleteBranch: (branchName, force, alsoDeleteRemoteBranch) =>
            void deleteBranch(branchName, force, alsoDeleteRemoteBranch),
        setUpstream: (branchName, upstream) =>
            void runOne(() => window.api.setBranchUpstream(branchName, upstream)),
        setPushRemote: (branchName, remote) => void setPushRemote(branchName, remote)
    }
}
