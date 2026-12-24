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

/** The picker's item for rebasing onto nothing else. `baseHash` is null when the list starts at the first commit. */
export function stayText(baseHash: string | null): string {
    return baseHash === null ? 'Stay at the start' : `Stay on ${shortHashOf(baseHash)}`
}

export const KEEP_MERGES_EXPLANATION =
    'Makes merge commits again. Otherwise their commits are applied one after another.'

export function addedText(count: number): string {
    return count === 1 ? '1 older commit was added' : `${count} older commits were added`
}

export function removedText(count: number, branchName: string): string {
    const commits = count === 1 ? '1 older commit' : `${count} older commits`
    return `${commits} will be removed from ${branchName}`
}

export const STOPPED_HERE_TEXT = 'Stopped here'

export function alreadyThereText(placeName: string): string {
    return `Already on ${placeName}`
}

export function everyCommitText(placeName: string, branchName: string): string {
    return `${placeName} already has every commit of ${branchName}`
}

export function moveForwardText(placeName: string, branchName: string): string {
    return `Start rebase to move ${branchName} forward to ${placeName}.`
}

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
        case 'empty-command':
            return 'Write the command or remove it'
    }
}

export function pushedText(commitHash: string, remote: string): string {
    return `${shortHashOf(commitHash)} is already on ${remote}. Rebasing it will mean a force push.`
}

export function commandMovedText(direction: 'up' | 'down'): string {
    return `Moved the command ${direction}`
}

/** What a screen reader says after rows move. */
export function movedText(commitHashes: string[], direction: 'up' | 'down'): string {
    const moved = commitHashes.length === 1 ? shortHashOf(commitHashes[0]) : `${commitHashes.length} commits`
    return `Moved ${moved} ${direction}`
}
