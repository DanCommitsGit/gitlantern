import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { Remote } from '../../shared/repository-types'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface RemoteActions {
    isRunning: boolean
    // The remote being fetched from, or null.
    fetchingRemoteName: string | null
    isAddOpen: boolean
    // The remote the Edit dialog is open for, or null when it's closed.
    remoteToEdit: Remote | null
    // The remote the Remove dialog is open for, or null when it's closed.
    remoteToRemove: Remote | null
    openAdd(): void
    openEdit(remote: Remote): void
    openRemove(remote: Remote): void
    closeDialog(): void
    fetch(remoteName: string): void
    add(remoteName: string, url: string): void
    edit(remoteName: string, newName: string, newUrl: string): void
    remove(remoteName: string): void
    // Makes a plain push of every branch without its own setting go to the remote, or with null stops doing that.
    setPushDefault(remoteName: string | null): void
}

// Reports the first failed record, or clears an earlier failure when every record succeeded.
function reportOutcome(records: CommandRecord[]): void {
    const failed = records.find((record) => record.exitCode !== 0)
    if (failed === undefined) resolveNotifications(NOTIFICATION_SOURCES.remotes)
    else
        raiseNotification(
            'error',
            failed.output || `${failed.typedCommand} failed`,
            NOTIFICATION_SOURCES.remotes
        )
}

export function useRemoteActions(
    runCommand: (command: () => Promise<CommandRecord | null>) => Promise<CommandRecord | null>,
    onRecord: (record: CommandRecord) => void
): RemoteActions {
    const [isRunning, setIsRunning] = useState(false)
    const [fetchingRemoteName, setFetchingRemoteName] = useState<string | null>(null)
    const [isAddOpen, setIsAddOpen] = useState(false)
    const [remoteToEdit, setRemoteToEdit] = useState<Remote | null>(null)
    const [remoteToRemove, setRemoteToRemove] = useState<Remote | null>(null)

    function closeDialog(): void {
        setIsAddOpen(false)
        setRemoteToEdit(null)
        setRemoteToRemove(null)
    }

    async function run(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null> {
        closeDialog()
        setIsRunning(true)
        try {
            return await runCommand(command)
        } finally {
            setIsRunning(false)
        }
    }

    async function runOne(command: () => Promise<CommandRecord>): Promise<void> {
        const record = await run(command)
        if (record !== null) reportOutcome([record])
    }

    async function fetch(remoteName: string): Promise<void> {
        setFetchingRemoteName(remoteName)
        try {
            await runOne(() => window.api.fetchRemote(remoteName))
        } finally {
            setFetchingRemoteName(null)
        }
    }

    // Passes every record but the last to onRecord; runCommand passes the last.
    async function edit(remoteName: string, newName: string, newUrl: string): Promise<void> {
        let records: CommandRecord[] = []
        await run(async () => {
            records = await window.api.editRemote(remoteName, newName, newUrl)
            records.slice(0, -1).forEach(onRecord)
            return records[records.length - 1]
        })
        if (records.length > 0) reportOutcome(records)
    }

    // Passes every record but the last to onRecord; runCommand passes the last.
    async function setPushDefault(remoteName: string | null): Promise<void> {
        let records: CommandRecord[] = []
        await run(async () => {
            records = await window.api.setPushRemotes({ allBranches: remoteName }, null)
            records.slice(0, -1).forEach(onRecord)
            return records[records.length - 1] ?? null
        })
        if (records.length > 0) reportOutcome(records)
    }

    return {
        isRunning,
        fetchingRemoteName,
        isAddOpen,
        remoteToEdit,
        remoteToRemove,
        openAdd: () => setIsAddOpen(true),
        openEdit: setRemoteToEdit,
        openRemove: setRemoteToRemove,
        closeDialog,
        fetch: (remoteName) => void fetch(remoteName),
        add: (remoteName, url) => void runOne(() => window.api.addRemote(remoteName, url)),
        edit: (remoteName, newName, newUrl) => void edit(remoteName, newName, newUrl),
        remove: (remoteName) => void runOne(() => window.api.removeRemote(remoteName)),
        setPushDefault: (remoteName) => void setPushDefault(remoteName)
    }
}
