import { describe, expect, it } from 'vitest'
import type { ReflogMove } from '../../shared/reflog-types'
import { listedMoves, moveTitle } from './reflog-text'

const HASH = 'a1b2c3d'.padEnd(40, '0')

function moveOf(message: string, changes: Partial<ReflogMove> = {}, hash = HASH): ReflogMove {
    return {
        entries: [],
        commit: {
            hash,
            parentHashes: [],
            refs: [],
            subject: 'Add login',
            body: '',
            authorName: 'Test Author',
            authorEmail: 'author@example.com',
            authorDate: '2026-01-01T00:00:00Z',
            committerDate: '2026-01-01T00:00:00Z'
        },
        message,
        time: 0,
        branchName: 'main',
        isLost: false,
        ...changes
    }
}

describe('moveTitle', () => {
    it.each([
        ['commit: Add login', 'Committed “Add login”'],
        ['commit (initial): Add readme', 'Made the first commit “Add readme”'],
        ['commit (amend): Add the login form', 'Amended “Add the login form”'],
        ['reword: Fix login', 'Reworded “Fix login”'],
        ['squash: Fix login', 'Squashed into “Fix login”'],
        ['rebase (squash): Fix login', 'Rebase in progress'],
        ['commit (merge): Merge branch fix', 'Committed “Merge branch fix”'],
        ['cherry-pick: Fix login', 'Cherry-picked “Fix login”'],
        ['revert: Revert "Fix login"', 'Reverted “Fix login”'],
        ['checkout: moving from main to feature/login', 'Switched from main to feature/login'],
        [`checkout: moving from main to ${HASH}`, 'Switched from main to a1b2c3d'],
        ['undo: moving from fix to main', 'Undo: switched from fix to main'],
        ['redo: moving to a1b2c3d', 'Redo'],
        ['rebase (finish): returning to refs/heads/main', 'Rebased main'],
        ['rebase -i (finish): returning to refs/heads/main', 'Rebased main'],
        ['pull --rebase (finish): returning to refs/heads/main', 'Pulled and rebased main'],
        ['rebase (abort): returning to refs/heads/main', 'Aborted a rebase of main'],
        ['rebase (pick): Fix login', 'Rebase in progress'],
        ['pull: Fast-forward', 'Pulled into main'],
        ['fetch: fast-forward', 'Fetched “Add login”'],
        ['pull -q --rebase: fast-forward', 'Fetched “Add login”'],
        ['fetch origin: forced-update', 'Fetched a force push to main'],
        ['fetch: storing head', 'Fetched main'],
        ['update by push', 'Pushed “Add login”'],
        ["merge fix: Merge made by the 'ort' strategy.", 'Merged fix into main'],
        ['clone: from https://example.com/repository.git', 'Cloned the repository'],
        ['branch: Created from HEAD', 'Created main'],
        ['branch: Created from origin/main', 'Created main from origin/main'],
        ['branch: Reset to HEAD~2', 'Reset main to a1b2c3d'],
        ['Branch: renamed refs/heads/trunk to refs/heads/main', 'Renamed trunk to main'],
        ['something git says later', 'something git says later'],
        ['', 'Moved to “Add login”']
    ])('%s', (message, title) => {
        expect(moveTitle(moveOf(message))).toBe(title)
    })

    it.each([
        [{ removed: 2, added: 0 }, 'Reset main back 2 commits'],
        [{ removed: 1, added: 0 }, 'Reset main back 1 commit'],
        [{ removed: 0, added: 3 }, 'Reset main forward 3 commits'],
        [{ removed: 2, added: 3 }, 'Reset main to a1b2c3d'],
        [{ removed: 0, added: 0 }, 'Reset main'],
        [undefined, 'Reset main to a1b2c3d']
    ])('a reset that moved %o', (reset, title) => {
        expect(moveTitle(moveOf('reset: moving to HEAD~2', { reset }))).toBe(title)
    })

    it('names HEAD when the branch is not known', () => {
        expect(moveTitle(moveOf('reset: moving to HEAD', { branchName: null }))).toBe('Reset HEAD to a1b2c3d')
    })
})

describe('listedMoves', () => {
    const switched = moveOf('checkout: moving from main to experiment', { isLost: true })
    const committed = moveOf('commit: Add login', { isLost: true })
    const kept = moveOf('commit: Add readme', {}, 'b'.repeat(40))

    it('lists every move', () => {
        expect(listedMoves([switched, committed, kept], false).map((entry) => entry.move)).toEqual([
            switched,
            committed,
            kept
        ])
    })

    it('lists each lost commit once, as the oldest move that reached it', () => {
        expect(listedMoves([switched, committed, kept], true).map((entry) => entry.move)).toEqual([committed])
    })

    it('keeps the id of a move when a newer one is added, even an identical one', () => {
        const [before] = listedMoves([committed], false)
        const [newer, after] = listedMoves([committed, committed], false)
        expect(after.id).toBe(before.id)
        expect(newer.id).not.toBe(before.id)
    })
})
