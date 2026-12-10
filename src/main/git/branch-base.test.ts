import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { checkedOutFromOf, createdFromOf, parseReflog, readBranchBase } from './branch-base'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('parseReflog', () => {
    it('reads the time and message of each entry', () => {
        expect(
            parseReflog('fix@{1767225600}\0branch: Created from main\nrelease@1@{5}\0commit: x\n')
        ).toEqual([
            { time: 1767225600, message: 'branch: Created from main' },
            { time: 5, message: 'commit: x' }
        ])
    })
})

describe('createdFromOf', () => {
    it('takes the start point of the oldest creation entry', () => {
        expect(
            createdFromOf([
                { time: 9, message: 'commit: later' },
                { time: 5, message: 'branch: Created from origin/main' }
            ])
        ).toEqual({ startPoint: 'origin/main', time: 5 })
        expect(createdFromOf([{ time: 1, message: 'clone: from https://example.com/x.git' }])).toBeNull()
    })
})

describe('checkedOutFromOf', () => {
    it('takes the first checkout to the branch at or after its creation', () => {
        const headReflog = [
            { time: 30, message: 'checkout: moving from main to fix' },
            { time: 20, message: 'checkout: moving from develop to fix' },
            { time: 10, message: 'checkout: moving from old to fix' },
            { time: 20, message: 'checkout: moving from main to prefix' }
        ]
        expect(checkedOutFromOf(headReflog, 'fix', 20)).toBe('develop')
        expect(checkedOutFromOf(headReflog, 'other', 0)).toBeNull()
    })
})

describe('readBranchBase', () => {
    let repository: TestRepository
    let gitPath: string

    function base(branchName: string): ReturnType<typeof readBranchBase> {
        return readBranchBase({ gitPath, repositoryPath: repository.path }, branchName)
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.git('commit', '-q', '--allow-empty', '-m', 'First')
    })

    afterEach(() => {
        repository.remove()
    })

    it('finds the branch that was checked out when the branch was made from HEAD', async () => {
        repository.git('branch', 'develop')
        repository.git('switch', '-q', 'develop')
        repository.git('switch', '-q', '-c', 'fix')

        await expect(base('fix')).resolves.toEqual({ kind: 'branch', name: 'develop' })
    })

    it('finds a named start point, as its remote upstream when it has one', async () => {
        const remote = createBareRemote()
        try {
            repository.git('remote', 'add', 'origin', remote.path)
            repository.git('push', '-q', '-u', 'origin', 'main')
            repository.git('branch', 'fix', 'main')

            await expect(base('fix')).resolves.toEqual({ kind: 'remote', name: 'origin/main' })
        } finally {
            remote.remove()
        }
    })

    it("falls back to origin's default branch", async () => {
        const remote = createBareRemote()
        try {
            repository.git('remote', 'add', 'origin', remote.path)
            repository.git('push', '-q', 'origin', 'main')
            repository.git('remote', 'set-head', 'origin', 'main')
            repository.git('reflog', 'expire', '--expire=all', '--all')

            await expect(base('main')).resolves.toEqual({ kind: 'remote', name: 'origin/main' })
        } finally {
            remote.remove()
        }
    })

    it('finds nothing without a reflog entry or a remote', async () => {
        await expect(base('main')).resolves.toBeNull()
    })
})
