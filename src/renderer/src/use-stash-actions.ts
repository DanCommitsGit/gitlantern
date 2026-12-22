import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { OperationKind, RepositoryStatus, Stash } from '../../shared/repository-types'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export interface StashActions {
    isRunning: boolean
    // The stash being dropped while its confirmation is open, or null.
    stashToDrop: Stash | null
    // The stash being branched from while its dialog is open, or null.
    stashToBranch: Stash | null
    // The new stash to make while its confirmation is open, or null.
    pushToConfirm: { message: string; includeUntracked: boolean; operation: OperationKind } | null
    push(message: string, includeUntracked: boolean): void
    confirmPush(): void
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
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>,
    status: RepositoryStatus | null
): StashActions {
    const [isRunning, setIsRunning] = useState(false)
    const [stashToDrop, setStashToDrop] = useState<Stash | null>(null)
    const [stashToBranch, setStashToBranch] = useState<Stash | null>(null)

    const [pushToConfirm, setPushToConfirm] = useState<StashActions['pushToConfirm']>(null)

    function closeDialog(): void {
        setPushToConfirm(null)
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

    function runPush(message: string, includeUntracked: boolean): void {
        void run(() => window.api.pushStash(message, includeUntracked))
    }

    function push(message: string, includeUntracked: boolean): void {
        // With a conflict left, git refuses to stash, so there is nothing to confirm.
        const operation = status?.unstaged.some((change) => change.status === 'U') ? null : status?.operation
        if (operation) setPushToConfirm({ message, includeUntracked, operation: operation.kind })
        else runPush(message, includeUntracked)
    }

    return {
        isRunning,
        pushToConfirm,
        confirmPush: () => pushToConfirm && runPush(pushToConfirm.message, pushToConfirm.includeUntracked),
        stashToDrop,
        stashToBranch,
        openDrop: setStashToDrop,
        openBranch: setStashToBranch,
        closeDialog,
        push,
        apply: (stash) => void run(() => window.api.applyStash(stash)),
        pop: (stash) => void run(() => window.api.popStash(stash)),
        drop: (stash) => void run(() => window.api.dropStash(stash)),
        putBack: (commitHash) => void run(() => window.api.restoreOldStash(commitHash)),
        createBranch: (stash, branchName) => void run(() => window.api.branchFromStash(stash, branchName))
    }
}
