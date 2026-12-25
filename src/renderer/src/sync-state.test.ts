import { describe, expect, it } from 'vitest'
import type { Branch, RepositoryStatus } from '../../shared/repository-types'
import { syncStateOf } from './sync-state'

function status(overrides: Partial<RepositoryStatus> = {}): RepositoryStatus {
    return {
        branchName: 'main',
        hasCommits: true,
        headHash: 'a'.repeat(40),
        upstream: 'origin/main',
        remotes: ['origin'],
        branchPushRemote: null,
        allBranchesPushRemote: null,
        unstaged: [],
        staged: [],
        operation: null,
        bisect: null,
        ...overrides
    }
}

function branch(overrides: Partial<Branch> = {}): Branch {
    return {
        name: 'main',
        ahead: 0,
        behind: 0,
        committedAt: 0,
        upstream: null,
        pullRemote: null,
        pushRemote: null,
        ...overrides
    }
}

describe('syncStateOf', () => {
    it('counts the commits only the current branch has, and only its upstream has', () => {
        const sync = syncStateOf(status(), [
            branch({ name: 'other', ahead: 9, behind: 9 }),
            branch({ ahead: 2, behind: 3 })
        ])

        expect(sync).toMatchObject({ ahead: 2, behind: 3, isDiverged: true })
    })

    it('is not diverged when only one side has new commits', () => {
        expect(syncStateOf(status(), [branch({ behind: 3 })]).isDiverged).toBe(false)
        expect(syncStateOf(status(), [branch({ ahead: 3 })]).isDiverged).toBe(false)
    })

    it('cannot pull or push without a remote', () => {
        const sync = syncStateOf(status({ remotes: [], upstream: null }), [branch()])

        expect(sync).toMatchObject({ hasRemote: false, canPull: false, canPush: false })
    })

    it('pushes a branch with no upstream by publishing it, and cannot pull it', () => {
        const sync = syncStateOf(status({ upstream: null }), [branch()])

        expect(sync).toMatchObject({
            canPull: false,
            canPush: true,
            publishTarget: { remote: 'origin', branchName: 'main' }
        })
    })

    it('cannot pull or push when not on a branch', () => {
        const sync = syncStateOf(status({ branchName: null, upstream: null }), [branch()])

        expect(sync).toMatchObject({ canPull: false, canPush: false, publishTarget: null })
    })
})

describe('syncStateOf remotes', () => {
    it('pulls from the upstream remote and pushes there too by default', () => {
        const sync = syncStateOf(status({ remotes: ['origin', 'backup'], upstream: 'origin/main' }), [
            branch()
        ])

        expect(sync).toMatchObject({ pullRemote: 'origin', pushRemote: 'origin', isSplit: false })
    })

    it('is split when the config sends pushes to a different remote than pulls come from', () => {
        const sync = syncStateOf(
            status({ remotes: ['origin', 'backup'], upstream: 'origin/main', branchPushRemote: 'backup' }),
            [branch()]
        )

        expect(sync).toMatchObject({ pullRemote: 'origin', pushRemote: 'backup', isSplit: true })
    })

    it('is not split when all use one remote that is not origin', () => {
        const sync = syncStateOf(
            status({ remotes: ['origin', 'backup'], upstream: 'backup/main', branchPushRemote: 'backup' }),
            [branch()]
        )

        expect(sync).toMatchObject({ pullRemote: 'backup', pushRemote: 'backup', isSplit: false })
    })

    it('is not split when the branch has no upstream to pull from', () => {
        const sync = syncStateOf(status({ remotes: ['origin', 'backup'], upstream: null }), [branch()])

        expect(sync).toMatchObject({ pullRemote: null, pushRemote: 'origin', isSplit: false })
    })
})
