import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { TagRequest } from '../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { Tag } from '../../shared/repository-types'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface TagActions {
    isRunning: boolean
    // The commit the Create tag dialog is open for, or null when it's closed.
    createTagCommitHash: string | null
    // The tag the Delete tag dialog is open for, or null when it's closed.
    tagToDelete: Tag | null
    openCreateTag(commitHash: string): void
    openDeleteTag(tag: Tag): void
    closeDialog(): void
    createTag(request: TagRequest): void
    pushTag(tagName: string): void
    deleteTag(tagName: string, alsoFromRemote: boolean): void
}

// Reports the first failed record, or clears an earlier failure when every record succeeded.
function reportOutcome(records: CommandRecord[]): void {
    const failed = records.find((record) => record.exitCode !== 0)
    if (failed === undefined) resolveNotifications(NOTIFICATION_SOURCES.tags)
    else
        raiseNotification(
            'error',
            failed.output || `${failed.typedCommand} failed`,
            NOTIFICATION_SOURCES.tags
        )
}

export function useTagActions(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>,
    onRecord: (record: CommandRecord) => void
): TagActions {
    const [isRunning, setIsRunning] = useState(false)
    const [createTagCommitHash, setCreateTagCommitHash] = useState<string | null>(null)
    const [tagToDelete, setTagToDelete] = useState<Tag | null>(null)

    function closeDialog(): void {
        setCreateTagCommitHash(null)
        setTagToDelete(null)
    }

    async function run(command: () => Promise<CommandRecord>): Promise<CommandRecord | null> {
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

    // Passes every record but the last to onRecord; runCommand passes the last.
    async function deleteTag(tagName: string, alsoFromRemote: boolean): Promise<void> {
        let records: CommandRecord[] = []
        await run(async () => {
            records = await window.api.deleteTag(tagName, alsoFromRemote)
            records.slice(0, -1).forEach(onRecord)
            return records[records.length - 1]
        })
        if (records.length > 0) reportOutcome(records)
    }

    return {
        isRunning,
        createTagCommitHash,
        tagToDelete,
        openCreateTag: (commitHash) => setCreateTagCommitHash(commitHash),
        openDeleteTag: (tag) => setTagToDelete(tag),
        closeDialog,
        createTag: (request) => void runOne(() => window.api.createTag(request)),
        pushTag: (tagName) => void runOne(() => window.api.pushTag(tagName)),
        deleteTag: (tagName, alsoFromRemote) => void deleteTag(tagName, alsoFromRemote)
    }
}
