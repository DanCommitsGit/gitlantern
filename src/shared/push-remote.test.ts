import { describe, expect, it } from 'vitest'
import { configuredPushRemoteOf, pushRemoteActionsOf } from './push-remote'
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

describe('pushRemoteActionsOf', () => {
    it('sets the remote for the branch', () => {
        const [action, ...others] = pushRemoteActionsOf(status(), { branch: 'backup' })

        expect(action.typedArguments).toEqual(['config', 'branch.main.pushRemote', 'backup'])
        expect(others).toEqual([])
    })

    it('sets the remote for all branches and removes the one of the branch', () => {
        const actions = pushRemoteActionsOf(status({ branchPushRemote: 'origin' }), {
            branch: null,
            allBranches: 'backup'
        })

        expect(actions.map((action) => action.typedArguments)).toEqual([
            ['config', '--unset', 'branch.main.pushRemote'],
            ['config', 'remote.pushDefault', 'backup']
        ])
    })

    it('leaves out settings that already have the value, and settings that are not mentioned', () => {
        expect(pushRemoteActionsOf(status({ branchPushRemote: 'backup' }), { branch: 'backup' })).toEqual([])
        expect(pushRemoteActionsOf(status(), { branch: null })).toEqual([])
        expect(pushRemoteActionsOf(status(), {})).toEqual([])
    })

    it('changes the setting of any branch from the settings read for it', () => {
        const settings = {
            branchName: 'fix/login',
            remotes: ['origin', 'backup'],
            branchPushRemote: 'origin',
            allBranchesPushRemote: null
        }

        expect(
            pushRemoteActionsOf(settings, { branch: 'backup' }).map((action) => action.typedArguments)
        ).toEqual([['config', 'branch.fix/login.pushRemote', 'backup']])
        expect(pushRemoteActionsOf(settings, { branch: 'origin' })).toEqual([])
    })

    it('refuses a remote that does not exist, and a branch setting when on no branch', () => {
        expect(() => pushRemoteActionsOf(status(), { branch: 'gone' })).toThrow(
            'There is no remote named gone'
        )
        expect(() => pushRemoteActionsOf(status({ branchName: null }), { branch: 'backup' })).toThrow(
            'There is no branch to change'
        )
    })
})
