import { describe, expect, it, vi } from 'vitest'
import type { Commit } from '../../shared/history-types'
import { commitMenuItems, type CommitMenuActions } from './commit-menu-items'

const commit: Commit = {
    hash: 'a'.repeat(40),
    parentHashes: ['b'.repeat(40)],
    refs: [],
    subject: 'Fix login',
    body: 'The token was never refreshed.',
    authorName: 'Test Author',
    authorEmail: 'author@example.com',
    authorDate: '2026-01-01T00:00:00Z'
}

function actionsWith(overrides: Partial<CommitMenuActions> = {}): CommitMenuActions {
    return { createTag: vi.fn(), copyText: vi.fn(), ...overrides }
}

function labels(items: ReturnType<typeof commitMenuItems>): string[] {
    return items.map((item) => item.label)
}

describe('commitMenuItems', () => {
    it('lists the tag and copy items, with the copy items in their own group', () => {
        const items = commitMenuItems(commit, actionsWith())

        expect(labels(items)).toEqual(['Create tag…', 'Copy hash', 'Copy message'])
        expect(items.map((item) => item.startsGroup ?? false)).toEqual([false, true, false])
    })

    it('copies the full hash and the whole message', () => {
        const actions = actionsWith()
        const [, copyHash, copyMessage] = commitMenuItems(commit, actions)

        copyHash.onSelect()
        copyMessage.onSelect()

        expect(actions.copyText).toHaveBeenNthCalledWith(1, commit.hash)
        expect(actions.copyText).toHaveBeenNthCalledWith(2, 'Fix login\n\nThe token was never refreshed.')
    })

    it('copies only the subject of a commit with no body', () => {
        const actions = actionsWith()

        commitMenuItems({ ...commit, body: '' }, actions)[2].onSelect()

        expect(actions.copyText).toHaveBeenCalledWith('Fix login')
    })

    it('opens the tag dialog for the commit', () => {
        const actions = actionsWith()

        commitMenuItems(commit, actions)[0].onSelect()

        expect(actions.createTag).toHaveBeenCalledWith(commit.hash)
    })
})
