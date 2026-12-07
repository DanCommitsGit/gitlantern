import { describe, expect, it, vi } from 'vitest'
import type { Commit } from '../../shared/history-types'
import type { RowMenuItem } from './components/RowMenu'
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
    return {
        headHash: commit.hash,
        switchTo: vi.fn(),
        createBranch: vi.fn(),
        reset: vi.fn(),
        replay: vi.fn(),
        createTag: vi.fn(),
        copyText: vi.fn(),
        ...overrides
    }
}

function labels(items: ReturnType<typeof commitMenuItems>): string[] {
    return items.map((item) => item.label)
}

describe('commitMenuItems', () => {
    it('lists the switch and tag items, then the copy items in their own group', () => {
        const items = commitMenuItems(commit, actionsWith())

        expect(labels(items)).toEqual([
            'Switch to this commit',
            'Create branch here…',
            'Create tag…',
            'Cherry-pick',
            'Revert',
            'Reset branch to here…',
            'Copy hash',
            'Copy message'
        ])
        expect(items.map((item) => item.startsGroup ?? false)).toEqual([
            false,
            false,
            false,
            true,
            false,
            true,
            true,
            false
        ])
    })

    it('greys out Cherry-pick on the commit HEAD points to, and Cherry-pick and Revert on a merge', () => {
        const disabledOf = (target: Commit, headHash: string): boolean[] =>
            commitMenuItems(target, actionsWith({ headHash }))
                .slice(3, 5)
                .map((item) => item.disabled ?? false)
        const merge = { ...commit, parentHashes: ['b'.repeat(40), 'c'.repeat(40)] }

        expect(disabledOf(commit, commit.hash)).toEqual([true, false])
        expect(disabledOf(commit, 'd'.repeat(40))).toEqual([false, false])
        expect(disabledOf(merge, 'd'.repeat(40))).toEqual([true, true])
    })

    it('greys out Reset branch to here… on the commit HEAD points to', () => {
        const resetItem = (headHash: string): RowMenuItem =>
            commitMenuItems(commit, actionsWith({ headHash }))[5]

        expect(resetItem(commit.hash).disabled).toBe(true)
        expect(resetItem('d'.repeat(40)).disabled).toBe(false)
    })

    it('opens the reset dialog for the commit', () => {
        const actions = actionsWith({ headHash: 'd'.repeat(40) })

        commitMenuItems(commit, actions)[5].onSelect()

        expect(actions.reset).toHaveBeenCalledWith(commit.hash)
    })

    it('replays the commit', () => {
        const actions = actionsWith({ headHash: 'd'.repeat(40) })
        const items = commitMenuItems(commit, actions)

        items[3].onSelect()
        items[4].onSelect()

        expect(actions.replay).toHaveBeenNthCalledWith(1, 'cherry-pick', commit.hash)
        expect(actions.replay).toHaveBeenNthCalledWith(2, 'revert', commit.hash)
    })

    it('greys out Switch to this commit on the commit HEAD points to', () => {
        const onHead = commitMenuItems(commit, actionsWith())[0]
        const elsewhere = commitMenuItems(commit, actionsWith({ headHash: 'c'.repeat(40) }))[0]

        expect(onHead.disabled).toBe(true)
        expect(elsewhere.disabled).toBe(false)
    })

    it('switches to the commit with no branch', () => {
        const actions = actionsWith({ headHash: 'c'.repeat(40) })

        commitMenuItems(commit, actions)[0].onSelect()

        expect(actions.switchTo).toHaveBeenCalledWith({ name: commit.hash, isRemote: false, isCommit: true })
    })

    it('copies the full hash and the whole message', () => {
        const actions = actionsWith()
        const [, , , , , , copyHash, copyMessage] = commitMenuItems(commit, actions)

        copyHash.onSelect()
        copyMessage.onSelect()

        expect(actions.copyText).toHaveBeenNthCalledWith(1, commit.hash)
        expect(actions.copyText).toHaveBeenNthCalledWith(2, 'Fix login\n\nThe token was never refreshed.')
    })

    it('copies only the subject of a commit with no body', () => {
        const actions = actionsWith()

        commitMenuItems({ ...commit, body: '' }, actions)[7].onSelect()

        expect(actions.copyText).toHaveBeenCalledWith('Fix login')
    })

    it('opens the branch dialog for the commit', () => {
        const actions = actionsWith()

        commitMenuItems(commit, actions)[1].onSelect()

        expect(actions.createBranch).toHaveBeenCalledWith(commit.hash)
    })

    it('opens the tag dialog for the commit', () => {
        const actions = actionsWith()

        commitMenuItems(commit, actions)[2].onSelect()

        expect(actions.createTag).toHaveBeenCalledWith(commit.hash)
    })
})
