import type { KeyboardEvent } from 'react'
import type { RebaseAction } from '../../shared/rebase-list'
import { rebaseActionOfKey } from './rebase-action-items'
import type { ListLine } from './rebase-list-lines'
import { RUN_AFTER_KEY } from './run-command-text'

interface RebaseKeys {
    // In the order shown.
    rows: readonly ListLine[]
    picked: ReadonlySet<string>
    // The row whose details show.
    selectedHash: string | null
    onRemoveCommand(id: string): void
    // Left out where commands can't be added.
    onRunAfter?(commitHash: string): void
    onSelect(commitHash: string): void
    onExtend(commitHash: string): void
    onSetAction(commitHashes: string[], action: RebaseAction): void
    // Moves the picked rows one place in the shown order, keeping focus on `focusedHash`.
    onStep(direction: 'up' | 'down', focusedHash: string): void
}

function isPlainLine(line: ListLine): boolean {
    return line.kind === 'command' && line.command === undefined
}

/** The keys that work while a row of the rebase list has focus. */
export function useRebaseKeys({
    rows,
    picked,
    selectedHash,
    onRemoveCommand,
    onRunAfter,
    onSelect,
    onExtend,
    onSetAction,
    onStep
}: RebaseKeys): (event: KeyboardEvent<HTMLElement>) => void {
    return (event) => {
        // Menus are portaled, but their key presses still arrive here.
        const target = event.target as HTMLElement
        if (!event.currentTarget.contains(target) || event.ctrlKey || event.metaKey) return
        const focusedHash = target.closest<HTMLElement>('[data-rebase-hash]')?.dataset.rebaseHash
        if (focusedHash === undefined) return

        const direction = event.key === 'ArrowUp' ? 'up' : event.key === 'ArrowDown' ? 'down' : null
        if (direction !== null) {
            event.preventDefault()
            if (event.altKey) {
                onStep(direction, focusedHash)
                return
            }
            const step = direction === 'up' ? -1 : 1
            let index = rows.findIndex((row) => row.commitHash === focusedHash) + step
            // A line such as `break` has nothing to show, and Shift picks commits only.
            while (
                rows[index] !== undefined &&
                (isPlainLine(rows[index]) || (event.shiftKey && rows[index].kind !== 'commit'))
            ) {
                index += step
            }
            const next = rows[index]
            if (next === undefined) return
            if (event.shiftKey) onExtend(next.commitHash)
            else onSelect(next.commitHash)
            return
        }

        const focused = rows.find((row) => row.commitHash === focusedHash)
        if (focused?.kind === 'command') {
            if (event.key !== 'Delete' || focused.command === undefined) return
            event.preventDefault()
            onRemoveCommand(focusedHash)
            return
        }
        if (event.key.toUpperCase() === RUN_AFTER_KEY && !event.altKey && selectedHash !== null) {
            if (onRunAfter === undefined || focused === undefined || focused.kind === 'left-out') return
            event.preventDefault()
            onRunAfter(focusedHash)
            return
        }

        const action = rebaseActionOfKey(event.key)
        if (action === undefined || event.altKey || picked.size === 0) return
        event.preventDefault()
        onSetAction([...picked], action)
    }
}
