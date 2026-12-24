import { describe, expect, it, vi } from 'vitest'
import type { RepositoryStatus } from '../../../shared/repository-types'
import type { CommitButton } from '../commit-button'
import { commitFormActions, softResetAction, stagingActions } from './changes-actions'
import { Contributions } from './contributions'
import type { SearchAction } from './search-action'

const status = { hasCommits: true, unstaged: [], staged: [] } as unknown as RepositoryStatus

const handlers = { stageAll: vi.fn(), unstageAll: vi.fn(), restoreAll: vi.fn() }

function disabledStagingRows(changes: Partial<RepositoryStatus>, lockReason: string | null): string[] {
    return stagingActions({ status: { ...status, ...changes }, lockReason, ...handlers })
        .filter((action) => action.disabled)
        .map((action) => action.id)
}

function commitRow(overrides: { hasSomethingToCommit?: boolean; stepBlockedReason?: string }): SearchAction {
    return commitFormActions({
        // A missing summary greys out the button.
        button: { kind: 'commit', isDisabled: true, hint: null } as CommitButton,
        hasSomethingToCommit: overrides.hasSomethingToCommit ?? true,
        conflictCount: 0,
        isStepRunning: false,
        stepBlockedReason: overrides.stepBlockedReason ?? null,
        lockReason: null,
        isAmendDisabled: false,
        focusSummary: vi.fn(),
        amend: vi.fn()
    })[0]
}

describe('the rows under Changes', () => {
    it('greys out the staging rows that have nothing to act on', () => {
        const changed = { path: 'a.txt', status: 'M' } as const
        expect(disabledStagingRows({ unstaged: [changed] }, null)).toEqual(['unstage-all'])
        expect(disabledStagingRows({ staged: [changed] }, null)).toEqual(['stage-all', 'restore-all'])
        expect(disabledStagingRows({ staged: [changed], unstaged: [changed] }, 'Wait')).toEqual([
            'stage-all',
            'unstage-all',
            'restore-all'
        ])
    })

    it('greys out Commit… as the button does, except for a missing summary', () => {
        expect(commitRow({}).disabled).toBe(false)
        expect(commitRow({ hasSomethingToCommit: false }).disabled).toBe(true)
        expect(commitRow({ stepBlockedReason: 'Save first' })).toMatchObject({
            disabled: true,
            note: 'Save first'
        })
    })

    it('greys out Soft reset on a commit with none before it', () => {
        expect(softResetAction(false, null, vi.fn()).disabled).toBe(true)
        expect(softResetAction(true, null, vi.fn()).disabled).toBe(false)
    })
})

describe('Contributions', () => {
    it('reads the items of the sources that are still added', () => {
        const contributions = new Contributions<number>()
        const remove = contributions.add(() => [1])
        contributions.add(() => [2])
        expect(contributions.read()).toEqual([1, 2])
        remove()
        expect(contributions.read()).toEqual([2])
    })

    it('tells subscribers once for the sources added and removed in one task', async () => {
        const contributions = new Contributions<number>()
        const listener = vi.fn()
        const unsubscribe = contributions.subscribe(listener)
        const remove = contributions.add(() => [1])
        contributions.add(() => [2])
        expect(listener).not.toHaveBeenCalled()
        await Promise.resolve()
        expect(listener).toHaveBeenCalledOnce()

        remove()
        await Promise.resolve()
        expect(listener).toHaveBeenCalledTimes(2)

        unsubscribe()
        contributions.add(() => [3])
        await Promise.resolve()
        expect(listener).toHaveBeenCalledTimes(2)
    })
})
