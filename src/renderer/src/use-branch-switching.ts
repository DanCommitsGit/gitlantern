import { useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { SwitchTarget } from '../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

// A switch git refused because it would overwrite changed files.
export interface BlockedSwitch {
    target: SwitchTarget
    output: string
    overwrittenPaths: string[]
}

// A switch git refused because another worktree has the branch checked out.
export interface BranchInOtherWorktree {
    branchName: string
    folder: string
}

export interface BranchSwitching {
    isRunning: boolean
    blockedSwitch: BlockedSwitch | null
    branchInOtherWorktree: BranchInOtherWorktree | null
    switchTo(target: SwitchTarget): void
    createBranch(branchName: string): void
    stashAndSwitch(): void
    stayOnBranch(): void
}

function reportOutcome(record: CommandRecord): void {
    if (record.exitCode === 0) resolveNotifications(NOTIFICATION_SOURCES.branchSwitch)
    else
        raiseNotification(
            'error',
            record.output || `${record.typedCommand} failed`,
            NOTIFICATION_SOURCES.branchSwitch
        )
}

export function useBranchSwitching(
    runCommand: (command: () => Promise<CommandRecord>) => Promise<CommandRecord | null>,
    onRecord: (record: CommandRecord) => void
): BranchSwitching {
    const [isRunning, setIsRunning] = useState(false)
    const [blockedSwitch, setBlockedSwitch] = useState<BlockedSwitch | null>(null)
    const [branchInOtherWorktree, setBranchInOtherWorktree] = useState<BranchInOtherWorktree | null>(null)

    async function run(command: () => Promise<CommandRecord>): Promise<CommandRecord | null> {
        setIsRunning(true)
        try {
            return await runCommand(command)
        } finally {
            setIsRunning(false)
        }
    }

    async function switchTo(target: SwitchTarget): Promise<void> {
        let overwrittenPaths: string[] = []
        let otherWorktree = null as string | null
        const record = await run(async () => {
            const result = await window.api.switchBranch(target)
            overwrittenPaths = result.overwrittenPaths
            otherWorktree = result.otherWorktree
            return result.record
        })
        if (record === null) return
        if (record.exitCode !== 0 && otherWorktree !== null) {
            resolveNotifications(NOTIFICATION_SOURCES.branchSwitch)
            setBranchInOtherWorktree({ branchName: target.name, folder: otherWorktree })
        } else if (record.exitCode !== 0 && overwrittenPaths.length > 0) {
            resolveNotifications(NOTIFICATION_SOURCES.branchSwitch)
            setBlockedSwitch({ target, output: record.output, overwrittenPaths })
        } else {
            reportOutcome(record)
        }
    }

    async function createBranch(branchName: string): Promise<void> {
        const record = await run(() => window.api.createBranch(branchName))
        if (record !== null) reportOutcome(record)
    }

    // Every command but the last is recorded here, and runCommand records the last.
    async function stashAndSwitch(): Promise<void> {
        if (blockedSwitch === null) return
        setBlockedSwitch(null)
        let failedRecord: CommandRecord | undefined
        const lastRecord = await run(async () => {
            const records = await window.api.stashAndSwitch(
                blockedSwitch.target,
                blockedSwitch.overwrittenPaths
            )
            records.slice(0, -1).forEach(onRecord)
            failedRecord = records.find((record) => record.exitCode !== 0)
            return records[records.length - 1]
        })
        if (lastRecord !== null) reportOutcome(failedRecord ?? lastRecord)
    }

    return {
        isRunning,
        blockedSwitch,
        branchInOtherWorktree,
        switchTo: (target) => void switchTo(target),
        createBranch: (branchName) => void createBranch(branchName),
        stashAndSwitch: () => void stashAndSwitch(),
        stayOnBranch: () => {
            setBlockedSwitch(null)
            setBranchInOtherWorktree(null)
        }
    }
}
