import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { BranchAtRequest, CommitReplay, ResetRequest } from '../../shared/git-actions'
import type { LastCommit } from '../../shared/commit-options'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { CommitReplayResult } from '../../shared/gitlantern-api'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

// A cherry-pick or revert that git stopped partway through.
export interface StoppedReplay {
    replay: CommitReplay
    commitHash: string
    // Git's message.
    output: string
    hasConflicts: boolean
}

export interface CommitActions {
    // True while a command from the commit menu runs.
    isRunning: boolean
    // The commit the Create branch dialog is open for, or null when it's closed.
    createBranchCommitHash: string | null
    // The commit the Reset branch dialog is open for, or null when it's closed.
    resetCommitHash: string | null
    // True while the open Create branch or Reset branch dialog was opened from the reflog.
    isFromReflog: boolean
    // The last commit, while the dialog asking to soft reset it is open, or null when it's closed.
    pushedCommitToUndo: LastCommit | null
    // The cherry-pick or revert whose stopped dialog is open, or null when it's closed.
    stoppedReplay: StoppedReplay | null
    openCreateBranch(commitHash: string, fromReflog?: boolean): void
    closeCreateBranch(): void
    // Soft resets the last commit, after asking first when a remote already has it.
    softResetLastCommit(): void
    confirmSoftReset(): void
    closeSoftReset(): void
    openReset(commitHash: string, fromReflog?: boolean): void
    closeReset(): void
    // Closes the Reset branch dialog and runs git reset. A failure is reported as a notification.
    reset(request: ResetRequest): void
    // Closes the Create branch dialog and runs the command. A failure is reported as a notification.
    createBranch(request: BranchAtRequest): void
    // A stop opens the stopped-replay dialog; any other failure is reported as a notification.
    replay(replay: CommitReplay, commitHash: string): void
    abortReplay(): void
    closeStoppedReplay(): void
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
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>,
    // Called with the message of the commit a soft reset undid.
    onMessageRestored: (summary: string, description: string) => void
): CommitActions {
    const [isRunning, setIsRunning] = useState(false)
    const [createBranchCommitHash, setCreateBranchCommitHash] = useState<string | null>(null)
    const [resetCommitHash, setResetCommitHash] = useState<string | null>(null)
    const [isFromReflog, setIsFromReflog] = useState(false)
    const [pushedCommitToUndo, setPushedCommitToUndo] = useState<LastCommit | null>(null)
    const [stoppedReplay, setStoppedReplay] = useState<StoppedReplay | null>(null)

    async function run(command: () => Promise<CommandRecord>): Promise<CommandRecord | null> {
        setCreateBranchCommitHash(null)
        setResetCommitHash(null)
        setPushedCommitToUndo(null)
        setStoppedReplay(null)
        setIsRunning(true)
        try {
            return await runCommand(command)
        } finally {
            setIsRunning(false)
        }
    }

    async function runAndReport(command: () => Promise<CommandRecord>): Promise<void> {
        const record = await run(command)
        if (record !== null) reportOutcome(record)
    }

    async function softReset(lastCommit: LastCommit): Promise<void> {
        const record = await run(() => window.api.softResetLastCommit())
        if (record === null) return
        reportOutcome(record)
        if (record.exitCode === 0) onMessageRestored(lastCommit.summary, lastCommit.description)
    }

    async function softResetLastCommit(): Promise<void> {
        let lastCommit: LastCommit
        try {
            lastCommit = await window.api.readLastCommit()
        } catch (error) {
            raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitActions)
            return
        }
        if (lastCommit.pushedTo === null) await softReset(lastCommit)
        else setPushedCommitToUndo(lastCommit)
    }

    async function replay(replayToRun: CommitReplay, commitHash: string): Promise<void> {
        let result: CommitReplayResult | null = null
        const record = await run(async () => {
            result = await window.api.replayCommit(replayToRun, commitHash)
            return result.record
        })
        if (record === null || result === null) return
        const { isStopped, hasConflicts } = result as CommitReplayResult
        if (record.exitCode !== 0 && isStopped) {
            resolveNotifications(NOTIFICATION_SOURCES.commitActions)
            setStoppedReplay({ replay: replayToRun, commitHash, output: record.output, hasConflicts })
        } else {
            reportOutcome(record)
        }
    }

    return {
        isRunning,
        createBranchCommitHash,
        resetCommitHash,
        isFromReflog,
        pushedCommitToUndo,
        stoppedReplay,
        softResetLastCommit: () => void softResetLastCommit(),
        confirmSoftReset: () => pushedCommitToUndo !== null && void softReset(pushedCommitToUndo),
        closeSoftReset: () => setPushedCommitToUndo(null),
        openReset: (commitHash, fromReflog = false) => {
            setIsFromReflog(fromReflog)
            setResetCommitHash(commitHash)
        },
        closeReset: () => setResetCommitHash(null),
        reset: (request) => void runAndReport(() => window.api.resetBranch(request)),
        openCreateBranch: (commitHash, fromReflog = false) => {
            setIsFromReflog(fromReflog)
            setCreateBranchCommitHash(commitHash)
        },
        closeCreateBranch: () => setCreateBranchCommitHash(null),
        createBranch: (request) => void runAndReport(() => window.api.createBranchAt(request)),
        replay: (replayToRun, commitHash) => void replay(replayToRun, commitHash),
        abortReplay: () => {
            if (stoppedReplay !== null) void runAndReport(() => window.api.abortOperation())
        },
        closeStoppedReplay: () => setStoppedReplay(null)
    }
}
