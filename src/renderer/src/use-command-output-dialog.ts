import { useEffect, useEffectEvent, useState } from 'react'
import type { Operation } from '../../shared/repository-types'
import type { CommandOutputSetting } from '../../shared/settings'
import { stopKeyOf } from './use-commit-message'

export interface CommandOutputDialogState {
    isOpen: boolean
    open(): void
    close(): void
}

interface CommandOutputDialogOptions {
    // undefined until the repository has been read.
    operation: Operation | null | undefined
    showOutput: CommandOutputSetting
    // A command stopped the rebase by changing files.
    onLeftChanges(): void
}

/**
 * Whether the output of a rebase's command shows. It opens by itself as the showOutput setting says, and closes when
 * there is no command to show anymore. A rebase already stopped when the window reads it opens nothing.
 */
export function useCommandOutputDialog({
    operation,
    showOutput,
    onLeftChanges
}: CommandOutputDialogOptions): CommandOutputDialogState {
    const [isOpen, setIsOpen] = useState(false)
    const [seen, setSeen] = useState<{ stopKey: string | null; isRunning: boolean } | null>(null)
    const [leftChangesKey, setLeftChangesKey] = useState<string | null>(null)

    const pause = operation?.pause
    const isRunning = operation?.running !== undefined
    const stopKey = pause?.why === 'command' ? stopKeyOf(operation ?? null) : null

    if (operation !== undefined && (seen?.stopKey !== stopKey || seen?.isRunning !== isRunning)) {
        setSeen({ stopKey, isRunning })
        const isNewStop = seen !== null && stopKey !== null && seen.stopKey !== stopKey
        if (isNewStop && pause?.why === 'command') {
            if (pause.outcome === 'failed' && showOutput !== 'when-asked') setIsOpen(true)
            if (pause.outcome === 'left-changes') setLeftChangesKey(stopKey)
        }
        if (seen !== null && isRunning && !seen.isRunning && showOutput === 'while-running') setIsOpen(true)
        if (stopKey === null && !isRunning) setIsOpen(false)
    }

    const reportLeftChanges = useEffectEvent(() => onLeftChanges())
    useEffect(() => {
        if (leftChangesKey !== null) reportLeftChanges()
    }, [leftChangesKey])

    return { isOpen, open: () => setIsOpen(true), close: () => setIsOpen(false) }
}
