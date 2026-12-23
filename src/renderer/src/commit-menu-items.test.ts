import { describe, expect, it, vi } from 'vitest'
import type { Commit } from '../../shared/history-types'
import type { PopupMenuItem } from './popup-menu-item'
import { commitMenuItems, type CommitMenuActions } from './commit-menu-items'

const commit: Commit = {
    hash: 'a'.repeat(40),
    parentHashes: ['b'.repeat(40)],
    refs: [],
    subject: 'Fix login',
    body: 'The token was never refreshed.',
    authorName: 'Test Author',
    authorEmail: 'author@example.com',
    authorDate: '2026-01-01T00:00:00Z',
    committerDate: '2026-01-01T00:00:00Z'
}

function actionsWith(overrides: Partial<CommitMenuActions> = {}): CommitMenuActions {
    return {
        headHash: 'd'.repeat(40),
        switchTo: vi.fn(),
        createBranch: vi.fn(),
        reset: vi.fn(),
        amend: vi.fn(),
        softResetLastCommit: vi.fn(),
        replay: vi.fn(),
        createTag: vi.fn(),
        copyText: vi.fn(),
        useMessage: vi.fn(),
        startFixup: vi.fn(),
        rewrite: { blockedReason: () => null, readBlock: vi.fn(), open: vi.fn() },
        interactiveRebase: vi.fn(),
        ...overrides
    }
}

function itemLabeled(items: PopupMenuItem[], label: string): PopupMenuItem {
    const item = items.find((candidate) => candidate.label === label)
    if (item === undefined) throw new Error(`No menu item ${label}`)
    return item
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
            'Fixup commit for aaaaaaa…',
            'Squash commit for aaaaaaa…',
            'Reword…',
            'Squash into previous commit…',
            'Drop…',
            'Interactive rebase from here…',
            'Reset branch to here…',
            'Copy hash',
            'Copy message',
            'Use this message'
        ])
        expect(items.map((item) => item.startsGroup ?? false)).toEqual([
            false,
            false,
            false,
            true,
            false,
            false,
            false,
            true,
            false,
            false,
            false,
            true,
            true,
            false,
            false
        ])
    })

    it('starts a fixup or squash commit for the commit', () => {
        const actions = actionsWith()
        const items = commitMenuItems(commit, actions)

        itemLabeled(items, 'Fixup commit for aaaaaaa…').onSelect?.()
        itemLabeled(items, 'Squash commit for aaaaaaa…').onSelect?.()

        expect(actions.startFixup).toHaveBeenNthCalledWith(1, {
            kind: 'fixup',
            commitHash: commit.hash,
            subject: 'Fix login'
        })
        expect(actions.startFixup).toHaveBeenNthCalledWith(2, {
            kind: 'squash',
            commitHash: commit.hash,
            subject: 'Fix login'
        })
    })

    it('fills the commit form with the commit message', () => {
        const actions = actionsWith()

        itemLabeled(commitMenuItems(commit, actions), 'Use this message').onSelect?.()

        expect(actions.useMessage).toHaveBeenCalledWith(
            { summary: 'Fix login', description: 'The token was never refreshed.' },
            'the message of aaaaaaa'
        )
    })

    it('greys out Cherry-pick on the commit HEAD points to, and Cherry-pick and Revert on a merge', () => {
        const disabledOf = (target: Commit, headHash: string): boolean[] =>
            ['Cherry-pick', 'Revert'].map(
                (label) =>
                    itemLabeled(commitMenuItems(target, actionsWith({ headHash })), label).disabled ?? false
            )
        const merge = { ...commit, parentHashes: ['b'.repeat(40), 'c'.repeat(40)] }

        expect(disabledOf(commit, commit.hash)).toEqual([true, false])
        expect(disabledOf(commit, 'd'.repeat(40))).toEqual([false, false])
        expect(disabledOf(merge, 'd'.repeat(40))).toEqual([true, true])
    })

    it.each([
        ['reword', 'Reword…', "Changes this commit's message"],
        ['squash', 'Squash into previous commit…', 'Combines this commit with the one before it'],
        ['drop', 'Drop…', 'Removes this commit and its changes from the branch']
    ])('opens the %s dialog, or greys out %s with the reason', (kind, label, explanation) => {
        const open = vi.fn()
        const itemWith = (reason: string | null): PopupMenuItem =>
            itemLabeled(
                commitMenuItems(
                    commit,
                    actionsWith({ rewrite: { blockedReason: () => reason, readBlock: vi.fn(), open } })
                ),
                label
            )

        itemWith(null).onSelect?.()

        expect(open).toHaveBeenCalledWith(kind, commit.hash)
        expect(itemWith(null)).toMatchObject({ disabled: false, tooltip: explanation })
        expect(itemWith('Not on main')).toMatchObject({ disabled: true, tooltip: 'Not on main' })
    })

    it('greys out Reset branch to here… on the commit HEAD points to', () => {
        const resetItem = (headHash: string): PopupMenuItem =>
            itemLabeled(commitMenuItems(commit, actionsWith({ headHash })), 'Reset branch to here…')

        expect(resetItem(commit.hash).disabled).toBe(true)
        expect(resetItem('d'.repeat(40)).disabled).toBe(false)
    })

    it('opens the reset dialog for the commit', () => {
        const actions = actionsWith()

        itemLabeled(commitMenuItems(commit, actions), 'Reset branch to here…').onSelect?.()

        expect(actions.reset).toHaveBeenCalledWith(commit.hash)
    })

    it('replays the commit', () => {
        const actions = actionsWith({ headHash: 'd'.repeat(40) })
        const items = commitMenuItems(commit, actions)

        items[3].onSelect?.()
        items[4].onSelect?.()

        expect(actions.replay).toHaveBeenNthCalledWith(1, 'cherry-pick', commit.hash)
        expect(actions.replay).toHaveBeenNthCalledWith(2, 'revert', commit.hash)
    })

    describe('on the commit HEAD points to', () => {
        const onHead = (target: Commit = commit): PopupMenuItem[] =>
            commitMenuItems(target, actionsWith({ headHash: target.hash }))

        it('starts with Amend… and Soft reset last commit in their own group', () => {
            const items = onHead()

            expect(items.slice(0, 3).map((item) => item.label)).toEqual([
                'Amend…',
                'Soft reset last commit',
                'Switch to this commit'
            ])
            expect(items.map((item) => item.startsGroup ?? false).slice(0, 3)).toEqual([false, false, true])
        })

        it('runs the amend and soft reset actions', () => {
            const actions = actionsWith({ headHash: commit.hash })
            const items = commitMenuItems(commit, actions)

            items[0].onSelect?.()
            items[1].onSelect?.()

            expect(actions.amend).toHaveBeenCalledOnce()
            expect(actions.softResetLastCommit).toHaveBeenCalledOnce()
        })

        it('greys out Soft reset last commit on the first commit', () => {
            const firstCommit = { ...commit, parentHashes: [] }

            expect(onHead()[1].disabled).toBe(false)
            expect(onHead(firstCommit)[1].disabled).toBe(true)
        })
    })

    it('leaves out Amend… and Soft reset last commit on any other commit', () => {
        expect(labels(commitMenuItems(commit, actionsWith()))).not.toContain('Amend…')
        expect(labels(commitMenuItems(commit, actionsWith()))).not.toContain('Soft reset last commit')
    })

    it('greys out Switch to this commit on the commit HEAD points to', () => {
        const onHead = commitMenuItems(commit, actionsWith({ headHash: commit.hash })).find(
            (item) => item.label === 'Switch to this commit'
        )
        const elsewhere = commitMenuItems(commit, actionsWith({ headHash: 'c'.repeat(40) }))[0]

        expect(onHead?.disabled).toBe(true)
        expect(elsewhere.disabled).toBe(false)
    })

    it('switches to the commit with no branch', () => {
        const actions = actionsWith({ headHash: 'c'.repeat(40) })

        commitMenuItems(commit, actions)[0].onSelect?.()

        expect(actions.switchTo).toHaveBeenCalledWith({ name: commit.hash, isRemote: false, isCommit: true })
    })

    it('copies the full hash and the whole message', () => {
        const actions = actionsWith()
        const items = commitMenuItems(commit, actions)
        const [copyHash, copyMessage] = [itemLabeled(items, 'Copy hash'), itemLabeled(items, 'Copy message')]

        copyHash.onSelect?.()
        copyMessage.onSelect?.()

        expect(actions.copyText).toHaveBeenNthCalledWith(1, commit.hash)
        expect(actions.copyText).toHaveBeenNthCalledWith(
            2,
            'Fix login\n\nThe token was never refreshed.',
            'the message of aaaaaaa'
        )
    })

    it('copies only the subject of a commit with no body', () => {
        const actions = actionsWith()

        itemLabeled(commitMenuItems({ ...commit, body: '' }, actions), 'Copy message').onSelect?.()

        expect(actions.copyText).toHaveBeenCalledWith('Fix login', 'the message of aaaaaaa')
    })

    it('opens the branch dialog for the commit', () => {
        const actions = actionsWith()

        commitMenuItems(commit, actions)[1].onSelect?.()

        expect(actions.createBranch).toHaveBeenCalledWith(commit.hash)
    })

    it('opens the tag dialog for the commit', () => {
        const actions = actionsWith()

        commitMenuItems(commit, actions)[2].onSelect?.()

        expect(actions.createTag).toHaveBeenCalledWith(commit.hash)
    })
})
