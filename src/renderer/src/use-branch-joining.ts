import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { BranchJoinRequest } from '../../shared/git-actions'
import type { BranchJoinResult } from '../../shared/gitlantern-api'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

// A merge, squash or rebase that git stopped partway through.
export interface StoppedJoin {
    request: BranchJoinRequest
    // Git's message.
    output: string
    hasConflicts: boolean
}

// A merge, squash or rebase git refused to start because of changed files.
export interface BlockedJoin {
    request: BranchJoinRequest
    // Git's message.
    output: string
    overwrittenPaths: string[]
}

export interface BranchJoining {
    // True while a merge, squash, rebase or abort runs.
    isRunning: boolean
    // The branch the Merge dialog is open for, or null when it's closed.
    mergeBranchName: string | null
    stoppedJoin: StoppedJoin | null
    blockedJoin: BlockedJoin | null
    openMerge(branchName: string): void
    closeMerge(): void
    // Closes the Merge dialog and runs the request.
    join(request: BranchJoinRequest): void
    stashAndJoin(): void
    closeBlockedJoin(): void
    abort(): void
    closeStoppedJoin(): void
}

function reportOutcome(record: CommandRecord): void {
    if (record.exitCode === 0) resolveNotifications(NOTIFICATION_SOURCES.branchJoin)
    else
        raiseNotification(
            'error',
            record.output || `${record.typedCommand} failed`,
            NOTIFICATION_SOURCES.branchJoin
        )
}

export function useBranchJoining(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>,
    onRecord: (record: CommandRecord) => void,
    // Called after a squash that worked, with the message for the commit that finishes it.
    onSquashed: (summary: string, description: string) => void
): BranchJoining {
    const [isRunning, setIsRunning] = useState(false)
    const [mergeBranchName, setMergeBranchName] = useState<string | null>(null)
    const [stoppedJoin, setStoppedJoin] = useState<StoppedJoin | null>(null)
    const [blockedJoin, setBlockedJoin] = useState<BlockedJoin | null>(null)

    async function run(command: () => Promise<CommandRecord>): Promise<CommandRecord | null> {
        setMergeBranchName(null)
        setStoppedJoin(null)
        setBlockedJoin(null)
        setIsRunning(true)
        try {
            return await runCommand(command)
        } finally {
            setIsRunning(false)
        }
    }

    function showResult(request: BranchJoinRequest, result: BranchJoinResult, canRetry: boolean): void {
        const { record } = result
        if (record.exitCode === 0) {
            resolveNotifications(NOTIFICATION_SOURCES.branchJoin)
            if (result.squashMessage)
                onSquashed(result.squashMessage.summary, result.squashMessage.description)
        } else if (result.isStopped) {
            resolveNotifications(NOTIFICATION_SOURCES.branchJoin)
            setStoppedJoin({ request, output: record.output, hasConflicts: result.hasConflicts })
        } else if (result.isBlockedByChanges && canRetry) {
            resolveNotifications(NOTIFICATION_SOURCES.branchJoin)
            setBlockedJoin({ request, output: record.output, overwrittenPaths: result.overwrittenPaths })
        } else {
            reportOutcome(record)
        }
    }

    async function join(request: BranchJoinRequest): Promise<void> {
        let result = null as BranchJoinResult | null
        const record = await run(async () => {
            result = await window.api.joinBranch(request)
            return result.record
        })
        if (record !== null && result !== null) showResult(request, result, true)
    }

    // Every command but the last is recorded here, and runCommand records the last.
    async function stashAndJoin(): Promise<void> {
        if (blockedJoin === null) return
        const { request, overwrittenPaths } = blockedJoin
        let joinResult = null as BranchJoinResult | null
        let stashRecord = undefined as CommandRecord | undefined
        const lastRecord = await run(async () => {
            const { records, result } = await window.api.stashAndJoinBranch(request, overwrittenPaths)
            records.slice(0, -1).forEach(onRecord)
            joinResult = result
            stashRecord = records[0]
            return records[records.length - 1]
        })
        if (lastRecord === null) return
        if (joinResult === null) {
            if (stashRecord) reportOutcome(stashRecord)
        } else {
            showResult(request, joinResult, false)
        }
    }

    async function abort(): Promise<void> {
        if (stoppedJoin === null) return
        const record = await run(() => window.api.abortBranchJoin(stoppedJoin.request.join))
        if (record !== null) reportOutcome(record)
    }

    return {
        isRunning,
        mergeBranchName,
        stoppedJoin,
        blockedJoin,
        openMerge: setMergeBranchName,
        closeMerge: () => setMergeBranchName(null),
        join: (request) => void join(request),
        stashAndJoin: () => void stashAndJoin(),
        closeBlockedJoin: () => setBlockedJoin(null),
        abort: () => void abort(),
        closeStoppedJoin: () => setStoppedJoin(null)
    }
}
