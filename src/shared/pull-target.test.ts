import { describe, expect, it } from 'vitest'
import { pullActionOf } from './pull-target'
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

describe('pullActionOf', () => {
    it('pulls the upstream when no remote is chosen, or the upstream remote is', () => {
        expect(pullActionOf(status(), 'merge').typedArguments).toEqual(['pull', '--no-rebase'])
        expect(pullActionOf(status(), 'merge', 'origin').typedArguments).toEqual(['pull', '--no-rebase'])
    })

    it('pulls the branch of the same name from another remote, without changing the upstream', () => {
        const action = pullActionOf(status(), 'rebase', 'backup')

        expect(action.typedArguments).toEqual(['pull', '--rebase', 'backup', 'main'])
        expect(action.gitArguments).toEqual(['pull', '--rebase', '--', 'backup', 'main'])
    })

    it('refuses a remote that does not exist, and a pull when on no branch', () => {
        expect(() => pullActionOf(status(), 'merge', 'gone')).toThrow('There is no remote named gone')
        expect(() => pullActionOf(status({ branchName: null }), 'merge', 'backup')).toThrow(
            'There is no branch to pull into'
        )
    })
})
