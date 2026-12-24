import { describe, expect, it, vi } from 'vitest'
import type { Commit } from '../../../shared/history-types'
import type { CommitMenuActions } from '../commit-menu-items'
import { commitSearchActions, type CommitSearchState } from './commit-steps'
import type { SearchAction } from './search-action'
import { findAction } from './find-action'

const commit: Commit = {
    hash: 'c'.repeat(40),
    parentHashes: ['p'.repeat(40)],
    refs: [],
    subject: 'Fix the login page',
    body: '',
    authorName: 'Ana',
    authorEmail: 'ana@example.com',
    authorDate: '2026-01-01T00:00:00Z',
    committerDate: '2026-01-01T00:00:00Z'
}

function stateWith(overrides: Partial<CommitMenuActions> = {}): CommitSearchState {
    return {
        actions: {
            headHash: 'a'.repeat(40),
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
        },
        branchName: 'main',
        lockReason: null,
        showCommit: vi.fn(),
        onRecord: vi.fn()
    }
}

const rowOf = (id: string, state: CommitSearchState, latest = state): SearchAction =>
    findAction(
        commitSearchActions(state, () => latest),
        id
    )!.commitPicker!.rowFor(commit)

describe('commitSearchActions', () => {
    it('runs the menu item on the picked commit', () => {
        const state = stateWith()
        rowOf('cherry-pick', state).onSelect!()
        expect(state.actions.replay).toHaveBeenCalledWith('cherry-pick', commit.hash)
        rowOf('show-commit', state).onSelect!()
        expect(state.showCommit).toHaveBeenCalledWith(commit.hash)
    })

    it('greys out a commit row by the state at the time the row is built', () => {
        const latest = stateWith({
            headHash: commit.hash,
            rewrite: { blockedReason: () => 'Not on this branch', readBlock: vi.fn(), open: vi.fn() }
        })
        expect(rowOf('cherry-pick', stateWith(), latest).disabled).toBe(true)
        const reword = rowOf('reword', stateWith(), latest)
        expect(reword).toMatchObject({ disabled: true, note: 'Not on this branch' })
    })

    it('greys out what changes the repository while a command runs', () => {
        const state = { ...stateWith(), lockReason: 'Wait' }
        expect(findAction(commitSearchActions(state), 'revert')).toMatchObject({ disabled: true })
        expect(rowOf('revert', state)).toMatchObject({ disabled: true, note: 'Wait' })
        expect(rowOf('copy-commit-hash', state).disabled).toBeFalsy()
    })

    it('asks git about a highlighted commit only for actions that rewrite', () => {
        const state = stateWith()
        for (const action of commitSearchActions(state)) action.commitPicker!.highlight(commit)
        expect(vi.mocked(state.actions.rewrite.readBlock).mock.calls.map(([kind]) => kind)).toEqual([
            'reword',
            'squash',
            'drop',
            'rebase'
        ])
    })
})
