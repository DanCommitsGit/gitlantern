import type { RebaseAction } from '../../shared/rebase-list'
import { shortHashOf } from '../../shared/short-hash'
import type { ListProblem } from './rebase-list-request'

export const ACTION_TEXT: Record<RebaseAction, { label: string; key: string; explanation: string }> = {
    pick: { label: 'Pick', key: 'P', explanation: 'Keeps this commit' },
    reword: { label: 'Reword', key: 'R', explanation: 'Keeps this commit and changes its message' },
    edit: { label: 'Edit', key: 'E', explanation: 'Stops at this commit so you can change it' },
    squash: {
        label: 'Squash',
        key: 'S',
        explanation: 'Combines this commit with the one before it, keeping both messages'
    },
    fixup: {
        label: 'Fixup',
        key: 'F',
        explanation: 'Combines this commit with the one before it, leaving out its message'
    },
    drop: { label: 'Drop', key: 'D', explanation: 'Removes this commit and its changes from the branch' }
}

export const REBASE_LIST_EXPLANATION = 'Rewrites the current branch as the list says'
export const MOVE_INSTRUCTIONS = 'Press Alt+Up or Alt+Down to move the row'

/** What Start rebase says on hover when the list can't start. */
export function problemText(problem: ListProblem): string {
    switch (problem.kind) {
        case 'unchanged':
            return 'Nothing has changed'
        case 'no-commits':
            return 'Keep at least one commit'
        case 'nothing-to-fold-into':
            return `${shortHashOf(problem.commitHash)} has no older commit to go into`
        case 'no-summary':
            return `Write a summary for ${shortHashOf(problem.commitHash)}`
    }
}

export function pushedText(commitHash: string, remote: string): string {
    return `${shortHashOf(commitHash)} is already on ${remote}. Rebasing it will mean a force push.`
}

/** What a screen reader says after rows move. */
export function movedText(commitHashes: string[], direction: 'up' | 'down'): string {
    const moved = commitHashes.length === 1 ? shortHashOf(commitHashes[0]) : `${commitHashes.length} commits`
    return `Moved ${moved} ${direction}`
}
