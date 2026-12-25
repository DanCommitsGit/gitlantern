import { describe, expect, it } from 'vitest'
import { branchPushRemoteActionOf, configuredPushRemoteOf } from './push-remote'
import type { RepositoryStatus } from './repository-types'

function status(overrides: Partial<RepositoryStatus> = {}): RepositoryStatus {
    return {
        branchName: 'main',
        hasCommits: true,
        headHash: 'a'.repeat(40),
        upstream: 'origin/main',
        remotes: ['origin', 'backup'],
        branchPushRemote: null,
        allBranchesPushRemote: null,
        unstaged: [],
        staged: [],
        operation: null,
        bisect: null,
        ...overrides
    }
}

describe('configuredPushRemoteOf', () => {
    it('is null when nothing is set', () => {
        expect(configuredPushRemoteOf(status())).toBeNull()
    })

    it('prefers the setting of the branch over the one for all branches', () => {
        expect(configuredPushRemoteOf(status({ allBranchesPushRemote: 'backup' }))).toBe('backup')
        expect(
            configuredPushRemoteOf(status({ branchPushRemote: 'origin', allBranchesPushRemote: 'backup' }))
        ).toBe('origin')
    })

    it('ignores a remote that does not exist', () => {
        expect(configuredPushRemoteOf(status({ branchPushRemote: 'gone' }))).toBeNull()
    })
})

describe('branchPushRemoteActionOf', () => {
    it('sets the remote for the branch', () => {
        expect(branchPushRemoteActionOf('fix/login', status(), 'backup')?.typedArguments).toEqual([
            'config',
            'branch.fix/login.pushRemote',
            'backup'
        ])
    })

    it('does nothing when the setting already names the remote', () => {
        expect(branchPushRemoteActionOf('main', status({ branchPushRemote: 'backup' }), 'backup')).toBeNull()
    })

    it('refuses a remote that does not exist', () => {
        expect(() => branchPushRemoteActionOf('main', status(), 'gone')).toThrow(
            'There is no remote named gone'
        )
    })
})
