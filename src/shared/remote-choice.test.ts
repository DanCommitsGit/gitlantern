import { describe, expect, it } from 'vitest'
import type { RepositoryStatus } from './repository-types'
import { tagRemoteOf } from './remote-choice'

function status(overrides: Partial<RepositoryStatus>): RepositoryStatus {
    return {
        branchName: 'main',
        hasCommits: true,
        headHash: 'a'.repeat(40),
        upstream: null,
        remotes: ['origin'],
        unstaged: [],
        staged: [],
        operation: null,
        ...overrides
    }
}

describe('tagRemoteOf', () => {
    it("uses the remote of the current branch's upstream", () => {
        expect(tagRemoteOf(status({ remotes: ['origin', 'team/fork'], upstream: 'team/fork/main' }))).toBe(
            'team/fork'
        )
    })

    it('falls back to origin, and then to the first remote', () => {
        expect(tagRemoteOf(status({ remotes: ['upstream', 'origin'] }))).toBe('origin')
        expect(tagRemoteOf(status({ remotes: ['upstream', 'fork'] }))).toBe('upstream')
    })

    it('is null without a remote', () => {
        expect(tagRemoteOf(status({ remotes: [] }))).toBeNull()
    })
})
