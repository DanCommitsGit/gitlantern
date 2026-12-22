import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { GitAction } from '../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { FileChange, OperationKind, RepositoryStatus, Stash } from '../../shared/repository-types'
import { planStash, stashAffectsOperation, type StashRequest } from '../../shared/stash-plan'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

// What the stash dialog is open for. `paths` are the files ticked at first; null ticks every tracked file.
export type StashDialogState = { kind: 'files'; paths: string[] | null } | { kind: 'staged' }

export interface StashActions {
    // The stash dialog's state, or null when the dialog is closed.
    newStash: StashDialogState | null
    openNew(state: StashDialogState): void
    isRunning: boolean
    // The stash being dropped while its confirmation is open, or null.
    stashToDrop: Stash | null
    // The stash being branched from while its dialog is open, or null.
    stashToBranch: Stash | null
    // The new stash to make while its confirmation is open, or null.
    pushToConfirm: { request: StashRequest; action: GitAction; operation: OperationKind } | null
    push(request: StashRequest): void
    confirmPush(): void
    openDrop(stash: Stash): void
    // Whether the confirmation for dropping every stash is open.
    isDroppingAll: boolean
    openDropAll(): void
    dropAll(): void
    // The file to restore from a stash while its confirmation is open, or null.
    fileToRestore: { stash: Stash; change: FileChange } | null
    openRestoreFile(stash: Stash, change: FileChange): void
    restoreFile(): void
    openBranch(stash: Stash): void
    closeDialog(): void
    apply(stash: Stash): void
    pop(stash: Stash): void
    drop(stash: Stash): void
    createBranch(stash: Stash, branchName: string): void
    // Adds a popped or dropped stash back to the list.
    putBack(commitHash: string): void
}

// Reports a failure with git's own message, such as a conflict, and clears an earlier failure after a success.
function reportOutcome(records: CommandRecord[]): void {
    const failed = records.find((record) => record.exitCode !== 0)
    if (failed === undefined) resolveNotifications(NOTIFICATION_SOURCES.stashes)
    else
        raiseNotification(
            'error',
            failed.output || `${failed.typedCommand} failed`,
            NOTIFICATION_SOURCES.stashes
        )
}

export function useStashActions(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>,
    onRecord: (record: CommandRecord) => void,
    status: RepositoryStatus | null
): StashActions {
    const [isRunning, setIsRunning] = useState(false)
    const [stashToDrop, setStashToDrop] = useState<Stash | null>(null)
    const [stashToBranch, setStashToBranch] = useState<Stash | null>(null)
    const [newStash, setNewStash] = useState<StashDialogState | null>(null)
    const [pushToConfirm, setPushToConfirm] = useState<StashActions['pushToConfirm']>(null)
    const [isDroppingAll, setIsDroppingAll] = useState(false)
    const [fileToRestore, setFileToRestore] = useState<StashActions['fileToRestore']>(null)

    function closeDialog(): void {
        setNewStash(null)
        setPushToConfirm(null)
        setStashToDrop(null)
        setStashToBranch(null)
        setIsDroppingAll(false)
        setFileToRestore(null)
    }

    async function run(command: () => Promise<CommandRecord>): Promise<void> {
        closeDialog()
        setIsRunning(true)
        try {
            const record = await runCommand(command)
            if (record !== null) reportOutcome([record])
        } finally {
            setIsRunning(false)
        }
    }

    // Passes every record but the last to onRecord; runCommand passes the last.
    async function runPush(request: StashRequest): Promise<void> {
        let records: CommandRecord[] = []
        closeDialog()
        setIsRunning(true)
        try {
            await runCommand(async () => {
                records = await window.api.pushStash(request)
                records.slice(0, -1).forEach(onRecord)
                return records[records.length - 1]
            })
            if (records.length > 0) reportOutcome(records)
        } finally {
            setIsRunning(false)
        }
    }

    function push(request: StashRequest): void {
        if (status === null) return
        // With a conflict left, git refuses to stash, so there is nothing to confirm.
        const operation = status.unstaged.some((change) => change.status === 'U') ? null : status.operation
        const plan = planStash(request, status)
        if (operation && stashAffectsOperation(operation.kind, plan, request, status)) {
            closeDialog()
            setPushToConfirm({ request, action: plan.action, operation: operation.kind })
        } else {
            void runPush(request)
        }
    }

    return {
        isRunning,
        newStash,
        openNew: setNewStash,
        pushToConfirm,
        confirmPush: () => pushToConfirm && void runPush(pushToConfirm.request),
        stashToDrop,
        stashToBranch,
        openDrop: setStashToDrop,
        openBranch: setStashToBranch,
        isDroppingAll,
        openDropAll: () => setIsDroppingAll(true),
        dropAll: () => void run(() => window.api.dropAllStashes()),
        fileToRestore,
        openRestoreFile: (stash, change) => setFileToRestore({ stash, change }),
        restoreFile: () => {
            if (fileToRestore === null) return
            const { stash, change } = fileToRestore
            void run(() => window.api.restoreFromStash(stash, change))
        },
        closeDialog,
        push,
        apply: (stash) => void run(() => window.api.applyStash(stash)),
        pop: (stash) => void run(() => window.api.popStash(stash)),
        drop: (stash) => void run(() => window.api.dropStash(stash)),
        putBack: (commitHash) => void run(() => window.api.restoreOldStash(commitHash)),
        createBranch: (stash, branchName) => void run(() => window.api.branchFromStash(stash, branchName))
    }
}
