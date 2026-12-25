import { describe, expect, it } from 'vitest'
import type { RepositoryStatus, TagList } from './repository-types'
import { tagRemoteOf, tagsWithRemoteState } from './remote-choice'

function status(overrides: Partial<RepositoryStatus>): RepositoryStatus {
    return {
        branchName: 'main',
        hasCommits: true,
        headHash: 'a'.repeat(40),
        upstream: null,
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

describe('tagsWithRemoteState', () => {
    const tag = { commitHash: 'a'.repeat(40), isAnnotated: false, subject: '', createdAt: 0 }
    const tags = [
        { ...tag, name: 'v2' },
        { ...tag, name: 'v1' }
    ]
    const isOnRemoteOf = (list: TagList, repositoryStatus: RepositoryStatus): (boolean | null)[] =>
        tagsWithRemoteState(list, repositoryStatus).map((markedTag) => markedTag.isOnRemote)

    it('marks which tags the tag remote has', () => {
        const remoteTags = { remote: 'origin', names: ['v1'] }

        expect(isOnRemoteOf({ tags, remoteTags }, status({}))).toEqual([false, true])
    })

    it("doesn't know when the tags were read from another remote or not at all", () => {
        const fromBackup = { remote: 'backup', names: ['v1'] }

        expect(isOnRemoteOf({ tags, remoteTags: fromBackup }, status({}))).toEqual([null, null])
        expect(isOnRemoteOf({ tags, remoteTags: null }, status({}))).toEqual([null, null])
    })
})
