import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readBranchDeletion, worktreeOf } from './branch-deletion'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readBranchDeletion', () => {
    let remote: ReturnType<typeof createBareRemote>
    let repository: TestRepository

    function deletionOf(branchName: string): ReturnType<typeof readBranchDeletion> {
        return readBranchDeletion(
            { gitPath: testGitPath(), repositoryPath: repository.path },
            branchName,
            'main'
        )
    }

    function commitOn(branchName: string, count: number): void {
        repository.git('switch', '-q', branchName)
        for (let index = 0; index < count; index++) {
            repository.git('commit', '-q', '--allow-empty', '-m', `${branchName} ${index}`)
        }
        repository.git('switch', '-q', 'main')
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        remote = createBareRemote()
        repository = createTestRepository()
        repository.git('remote', 'add', 'origin', remote.path)
        repository.git('commit', '-q', '--allow-empty', '-m', 'First')
        repository.git('branch', 'fix')
    })

    afterEach(() => {
        repository.remove()
        remote.remove()
    })

    it('finds a branch merged into HEAD loses nothing', async () => {
        expect(await deletionOf('fix')).toEqual({
            remoteBranch: null,
            localOnly: { mergedInto: 'main', isMerged: true, lostCommitCount: 0 },
            withRemoteBranch: null
        })
    })

    it('counts the commits only the branch has', async () => {
        commitOn('fix', 2)

        expect((await deletionOf('fix')).localOnly).toEqual({
            mergedInto: 'main',
            isMerged: false,
            lostCommitCount: 2
        })
    })

    it("doesn't count commits a tag or another branch keeps", async () => {
        commitOn('fix', 2)
        repository.git('tag', 'kept', 'fix~1')
        repository.git('branch', 'other', 'fix')

        expect((await deletionOf('fix')).localOnly).toEqual({
            mergedInto: 'main',
            isMerged: false,
            lostCommitCount: 0
        })
    })

    it('checks against the upstream, and against HEAD once the remote branch is deleted too', async () => {
        commitOn('fix', 1)
        repository.git('push', '-q', '-u', 'origin', 'fix')

        expect(await deletionOf('fix')).toEqual({
            remoteBranch: { remote: 'origin', branchName: 'fix' },
            localOnly: { mergedInto: 'origin/fix', isMerged: true, lostCommitCount: 0 },
            withRemoteBranch: { mergedInto: 'main', isMerged: false, lostCommitCount: 1 }
        })
    })

    it('uses the name the branch has on the remote', async () => {
        repository.git('push', '-q', '-u', 'origin', 'fix:other')

        expect((await deletionOf('fix')).remoteBranch).toEqual({ remote: 'origin', branchName: 'other' })
    })

    it('offers no remote branch for a local upstream', async () => {
        commitOn('fix', 1)
        repository.git('branch', '-q', '-u', 'main', 'fix')

        expect(await deletionOf('fix')).toEqual({
            remoteBranch: null,
            localOnly: { mergedInto: 'main', isMerged: false, lostCommitCount: 1 },
            withRemoteBranch: null
        })
    })
})

describe('worktreeOf', () => {
    const output = [
        'worktree C:/repo',
        'HEAD 1111111111111111111111111111111111111111',
        'branch refs/heads/main',
        '',
        'worktree C:/repo/.claude/worktrees/fix',
        'HEAD 2222222222222222222222222222222222222222',
        'branch refs/heads/fix',
        '',
        'worktree C:/detached',
        'HEAD 3333333333333333333333333333333333333333',
        'detached',
        ''
    ].join('\n')

    it('finds the worktree a branch is checked out in', () => {
        expect(worktreeOf(output, 'fix')).toBe('C:/repo/.claude/worktrees/fix')
        expect(worktreeOf(output, 'main')).toBe('C:/repo')
    })

    it('gives null for a branch no worktree has', () => {
        expect(worktreeOf(output, 'fi')).toBeNull()
    })
})
