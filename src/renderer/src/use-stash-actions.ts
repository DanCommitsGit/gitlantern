import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { Stash } from '../../shared/repository-types'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface StashActions {
    isRunning: boolean
    // The stash being dropped while its confirmation is open, or null.
    stashToDrop: Stash | null
    // The stash being branched from while its dialog is open, or null.
    stashToBranch: Stash | null
    push(message: string, includeUntracked: boolean): void
    openDrop(stash: Stash): void
    openBranch(stash: Stash): void
    closeDialog(): void
    apply(stash: Stash): void
    pop(stash: Stash): void
    drop(stash: Stash): void
    createBranch(stash: Stash, branchName: string): void
    // Adds a popped or dropped stash back to the list.
    putBack(commitHash: string): void
}

export function useStashActions(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>
): StashActions {
    const [isRunning, setIsRunning] = useState(false)
    const [stashToDrop, setStashToDrop] = useState<Stash | null>(null)
    const [stashToBranch, setStashToBranch] = useState<Stash | null>(null)

    function closeDialog(): void {
        setStashToDrop(null)
        setStashToBranch(null)
    }

    // Reports a failure with git's own message, such as a conflict, and clears an earlier failure after a success.
    async function run(command: () => Promise<CommandRecord>): Promise<void> {
        closeDialog()
        setIsRunning(true)
        try {
            const record = await runCommand(command)
            if (record === null) return
            if (record.exitCode === 0) resolveNotifications(NOTIFICATION_SOURCES.stashes)
            else
                raiseNotification(
                    'error',
                    record.output || `${record.typedCommand} failed`,
                    NOTIFICATION_SOURCES.stashes
                )
        } finally {
            setIsRunning(false)
        }
    }

    return {
        isRunning,
        stashToDrop,
        stashToBranch,
        openDrop: setStashToDrop,
        openBranch: setStashToBranch,
        closeDialog,
        push: (message, includeUntracked) => void run(() => window.api.pushStash(message, includeUntracked)),
        apply: (stash) => void run(() => window.api.applyStash(stash)),
        pop: (stash) => void run(() => window.api.popStash(stash)),
        drop: (stash) => void run(() => window.api.dropStash(stash)),
        putBack: (commitHash) => void run(() => window.api.restoreOldStash(commitHash)),
        createBranch: (stash, branchName) => void run(() => window.api.branchFromStash(stash, branchName))
    }
}
