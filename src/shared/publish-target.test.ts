import { describe, expect, it } from 'vitest'
import { defaultPushRemoteOf, pushActionOf } from './publish-target'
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

describe('defaultPushRemoteOf', () => {
    it('is the upstream remote, including one whose name holds a slash', () => {
        expect(defaultPushRemoteOf(status())).toBe('origin')
        expect(
            defaultPushRemoteOf(status({ remotes: ['origin', 'team/fork'], upstream: 'team/fork/main' }))
        ).toBe('team/fork')
    })

    it('is the remote publishing would use when the branch has no upstream', () => {
        expect(defaultPushRemoteOf(status({ upstream: null, remotes: ['backup', 'origin'] }))).toBe('origin')
    })

    it('is the remote the config names for pushing, even when the upstream is on another remote', () => {
        expect(defaultPushRemoteOf(status({ branchPushRemote: 'backup' }))).toBe('backup')
        expect(defaultPushRemoteOf(status({ upstream: null, allBranchesPushRemote: 'backup' }))).toBe(
            'backup'
        )
    })

    it('is null when the branch has nothing to push to', () => {
        expect(defaultPushRemoteOf(status({ upstream: null, hasCommits: false }))).toBeNull()
        expect(defaultPushRemoteOf(status({ upstream: null, branchName: null }))).toBeNull()
    })
})

describe('pushActionOf', () => {
    it('pushes to the upstream when no remote is chosen', () => {
        expect(pushActionOf(status()).typedArguments).toEqual(['push', '--follow-tags'])
    })

    it('pushes to the upstream when its remote is chosen', () => {
        expect(pushActionOf(status(), 'origin').typedArguments).toEqual(['push', '--follow-tags'])
    })

    it('names the upstream remote when another remote is set for pushing and the upstream remote is chosen', () => {
        const action = pushActionOf(status({ branchPushRemote: 'backup' }), 'origin')

        expect(action.typedArguments).toEqual(['push', '--follow-tags', 'origin', 'main'])
    })

    it('pushes without naming a remote when the one set for pushing is chosen', () => {
        expect(pushActionOf(status({ branchPushRemote: 'backup' }), 'backup').typedArguments).toEqual([
            'push',
            '--follow-tags'
        ])
    })

    it('pushes once to another remote without setting an upstream', () => {
        const action = pushActionOf(status(), 'backup')

        expect(action.typedArguments).toEqual(['push', '--follow-tags', 'backup', 'main'])
        expect(action.gitArguments).toEqual(['push', '--follow-tags', '--', 'backup', 'main'])
    })

    it('publishes to the chosen remote when the branch has no upstream', () => {
        expect(pushActionOf(status({ upstream: null }), 'backup').typedArguments).toEqual([
            'push',
            '--follow-tags',
            '-u',
            'backup',
            'main'
        ])
    })

    it('refuses a remote the repository does not have, and a push from no branch', () => {
        expect(() => pushActionOf(status(), '--mirror')).toThrow('There is no remote named --mirror')
        expect(() => pushActionOf(status({ branchName: null }), 'origin')).toThrow(
            'There is no branch to push'
        )
    })
})
