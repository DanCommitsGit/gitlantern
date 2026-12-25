import { useEffect, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import type { UndoDirection, UndoOutcome, UndoState } from '../../shared/undo'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'
import { showToast } from './toast'
import { undoneMessage } from './undo-message'
import { useMenuCommand } from './use-menu-command'

type CommitMessage = { summary: string; description: string }

export interface Undo {
    state: UndoState
    isRunning: boolean
    // Why Undo and Redo are off, to show on the buttons, or null.
    offReason: string | null
    run(direction: UndoDirection): void
}

interface UndoOptions {
    // Goes up each time the repository is read again, which is when the undo state can have changed.
    refreshCount: number
    // While git is stopped partway, as on a merge conflict, Undo and Redo can't run.
    isBlocked: boolean
    // Also turns both off, and says why.
    offReason: string | null
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    onRecord(record: CommandRecord): void
    onCommitUndone(message: CommitMessage): void
    onCommitRedone(message: CommitMessage): void
}

const NO_STEPS: UndoState = { undo: null, redo: null }

function isEditingText(): boolean {
    const element = document.activeElement
    if (element instanceof HTMLInputElement) return !['checkbox', 'radio', 'button'].includes(element.type)
    return (
        element instanceof HTMLTextAreaElement ||
        (element instanceof HTMLElement && element.isContentEditable)
    )
}

function report(direction: UndoDirection, outcome: UndoOutcome): void {
    if (outcome.kind === 'nothing-to-do') return
    if (outcome.kind === 'done') {
        resolveNotifications(NOTIFICATION_SOURCES.undo)
        showToast(undoneMessage(outcome.label, direction, { platform: window.api.platform }))
    } else if (outcome.kind === 'refused') {
        raiseNotification(
            'error',
            `Can't ${direction} ${outcome.label}: ${outcome.reason}.`,
            NOTIFICATION_SOURCES.undo
        )
    } else {
        const failed = outcome.records.at(-1)
        raiseNotification(
            'error',
            `Couldn't ${direction} ${outcome.label}: ${failed?.output || `${failed?.typedCommand} failed`}`,
            NOTIFICATION_SOURCES.undo
        )
    }
}

/**
 * The newest action Undo would take back and Redo would do again, and the Undo and Redo shortcuts. In a text field the
 * shortcuts undo and redo typing instead.
 */
export function useUndo({
    refreshCount,
    isBlocked,
    offReason,
    runCommand,
    onRecord,
    onCommitUndone,
    onCommitRedone
}: UndoOptions): Undo {
    const [state, setState] = useState(NO_STEPS)
    const [isRunning, setIsRunning] = useState(false)

    useEffect(() => {
        let isCurrent = true
        window.api.readUndoState().then(
            (nextState) => isCurrent && setState(nextState),
            () => isCurrent && setState(NO_STEPS)
        )
        return () => {
            isCurrent = false
        }
    }, [refreshCount])

    async function run(direction: UndoDirection): Promise<void> {
        // Set inside the command below, which TypeScript can't see, so the declared type keeps it from narrowing to null.
        let outcome = null as UndoOutcome | null
        setIsRunning(true)
        await runCommand(async () => {
            outcome = await window.api.undo(direction)
            if (outcome.kind !== 'done' && outcome.kind !== 'failed') return null
            outcome.records.slice(0, -1).forEach(onRecord)
            return outcome.records.at(-1) ?? null
        })
        setIsRunning(false)
        if (outcome === null) return
        report(direction, outcome)
        if (outcome.kind !== 'done' || outcome.commitMessage === null) return
        if (direction === 'undo') onCommitUndone(outcome.commitMessage)
        else onCommitRedone(outcome.commitMessage)
    }

    const canRun = (direction: UndoDirection): boolean =>
        !isRunning && !isBlocked && offReason === null && state[direction] !== null

    // The shortcuts stay on while nothing can be undone, so they still undo typing in a text field.
    function shortcut(direction: UndoDirection): () => void {
        return () => {
            if (isEditingText()) document.execCommand(direction)
            else if (canRun(direction)) void run(direction)
        }
    }
    useMenuCommand('undo', shortcut('undo'))
    useMenuCommand('redo', shortcut('redo'))

    return { state, offReason, isRunning: isRunning || isBlocked, run: (direction) => void run(direction) }
}
