import type { KeyboardEvent } from 'react'
import type { RebaseAction } from '../../shared/rebase-list'
import { rebaseActionOfKey } from './rebase-action-items'
import type { ListLine } from './rebase-list-lines'

interface RebaseKeys {
    // In the order shown.
    rows: readonly { commitHash: string; kind: ListLine['kind'] }[]
    picked: ReadonlySet<string>
    onSelect(commitHash: string): void
    onExtend(commitHash: string): void
    onSetAction(commitHashes: string[], action: RebaseAction): void
    // Moves the picked rows one place in the shown order, keeping focus on `focusedHash`.
    onStep(direction: 'up' | 'down', focusedHash: string): void
}

/** The keys that work while a row of the rebase list has focus. */
export function useRebaseKeys({
    rows,
    picked,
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
            // A command has nothing to show, and Shift picks commits only.
            while (
                rows[index] !== undefined &&
                (rows[index].kind === 'command' || (event.shiftKey && rows[index].kind !== 'commit'))
            ) {
                index += step
            }
            const next = rows[index]
            if (next === undefined) return
            if (event.shiftKey) onExtend(next.commitHash)
            else onSelect(next.commitHash)
            return
        }

        const action = rebaseActionOfKey(event.key)
        if (action === undefined || event.altKey || picked.size === 0) return
        event.preventDefault()
        onSetAction([...picked], action)
    }
}
