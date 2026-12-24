import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { RewriteResult } from '../../shared/rewrite-types'
import { readSquashDetails } from './rewrite-details'
import type { GitRepository } from './run-git'
import { squashCommit } from './squash-commit'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('squashing a commit into the one before it', () => {
    let repository: TestRepository

    function inRepository(): GitRepository {
        return { gitPath: testGitPath(), repositoryPath: repository.path }
    }

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    function commitFile(path: string, contents: string, summary: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
        repository.git('commit', '-qm', summary)
    }

    function subjects(): string {
        return repository.git('log', '--topo-order', '--format=%s')
    }

    function squash(revision: string, summary = 'Squashed', description = ''): Promise<RewriteResult> {
        return squashCommit(inRepository(), {
            commitHash: hashOf(revision),
            headHash: hashOf('HEAD'),
            message: { summary, description },
            movesOtherBranches: false
        })
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        commitFile('first.txt', 'first\n', 'First')
        commitFile('second.txt', 'second\n', 'Second')
        commitFile('third.txt', 'third\n', 'Third')
        commitFile('fourth.txt', 'fourth\n', 'Fourth')
    })

    afterEach(() => {
        repository.remove()
    })

    it("keeps the later commit's files and the earlier commit's parents, author and date", async () => {
        repository.git('reset', '-q', '--hard', 'HEAD~3')
        repository.writeFile('second.txt', 'second\n')
        repository.git('add', 'second.txt')
        repository.git(
            'commit',
            '-qm',
            'Second',
            '--author=Earlier Person <earlier@example.com>',
            '--date=2020-02-02T00:00:00Z'
        )
        commitFile('third.txt', 'third\n', 'Third')
        commitFile('fourth.txt', 'fourth\n', 'Fourth')
        const [fourthHash, thirdHash, secondHash, firstHash] = ['HEAD', 'HEAD~1', 'HEAD~2', 'HEAD~3'].map(
            hashOf
        )
        const trees = repository.git('log', '--format=%T', '-2')

        const result = await squash('HEAD~1', 'Second and third', 'Both.')

        expect(result.record).toMatchObject({
            exitCode: 0,
            typedCommand: `git rebase -i ${firstHash.slice(0, 7)}`
        })
        expect(subjects()).toBe('Fourth\nSecond and third\nFirst\n')
        expect(repository.git('log', '--format=%T', '-2')).toBe(trees)
        expect(repository.git('log', '-1', '--date=iso-strict', '--format=%an %ae %ad', 'HEAD~1')).toContain(
            'Earlier Person earlier@example.com 2020-02-02'
        )
        expect(repository.git('log', '-1', '--format=%B', 'HEAD~1').trim()).toBe('Second and third\n\nBoth.')
        expect(hashOf('HEAD~2')).toBe(firstHash)
        expect(result.newHashes).toEqual({
            [secondHash]: hashOf('HEAD~1'),
            [thirdHash]: hashOf('HEAD~1'),
            [fourthHash]: hashOf('HEAD')
        })
        expect(repository.git('reflog', '-1', '--format=%gs', 'main').trim()).toBe('squash: Second and third')
    })

    it('squashes into the first commit', async () => {
        const result = await squash('HEAD~2')

        expect(result.record.typedCommand).toBe('git rebase -i --root')
        expect(subjects()).toBe('Fourth\nThird\nSquashed\n')
        expect(repository.git('log', '-1', '--format=%P', 'HEAD~2').trim()).toBe('')
        expect(repository.git('ls-tree', '--name-only', 'HEAD~2')).toBe('first.txt\nsecond.txt\n')
    })

    it('keeps a later merge that was resolved by hand', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('fourth.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('fourth.txt', 'main\n', 'Main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('fourth.txt', 'resolved by hand\n')
        repository.git('commit', '-qam', 'Merge side')
        const mergeTree = hashOf('HEAD^{tree}')

        const result = await squash('HEAD~3')

        expect(result.record.typedCommand).toMatch(/^git rebase -i --rebase-merges /)
        expect(hashOf('HEAD^{tree}')).toBe(mergeTree)
        expect(repository.git('log', '-1', '--format=%s', 'HEAD^2').trim()).toBe('Side')
    })

    it('squashes into a merge, keeping the parents of the merge', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '-m', 'Merge side', 'side')
        commitFile('after.txt', 'after\n', 'After the merge')
        const parents = repository.git('log', '-1', '--format=%P', 'HEAD~1')

        const result = await squash('HEAD')

        expect(result.record.typedCommand).toMatch(/^git rebase -i --rebase-merges /)
        expect(repository.git('log', '-1', '--format=%P')).toBe(parents)
        expect(repository.git('ls-tree', '--name-only', 'HEAD')).toContain('after.txt')
    })

    it('leaves staged, unstaged and untracked changes as they were', async () => {
        repository.writeFile('first.txt', 'staged\n')
        repository.git('add', 'first.txt')
        repository.writeFile('second.txt', 'unstaged\n')
        repository.writeFile('scratch.txt', 'untracked\n')
        const changes = (): string =>
            repository.git('status', '--porcelain') +
            repository.git('diff') +
            repository.git('diff', '--cached')
        const before = changes()

        await squash('HEAD~1')

        expect(changes()).toBe(before)
    })

    it('gives the post-rewrite hook both squashed commits', async () => {
        repository.writeExecutable('.git/hooks/post-rewrite', '#!/bin/sh\ncat > .git/rewritten\n')
        const [thirdHash, secondHash] = ['HEAD~1', 'HEAD~2'].map(hashOf)
        const fourthHash = hashOf('HEAD')

        await squash('HEAD~1')

        expect(readFileSync(join(repository.path, '.git', 'rewritten'), 'utf8')).toBe(
            `${secondHash} ${hashOf('HEAD~1')}\n${thirdHash} ${hashOf('HEAD~1')}\n${fourthHash} ${hashOf('HEAD')}\n`
        )
    })

    it('refuses the first commit', async () => {
        await expect(squash('HEAD~3')).rejects.toThrow('The first commit has no commit before it')
    })

    it('refuses a commit that is not on the current branch', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('side.txt', 'side\n', 'Side')
        const sideHash = hashOf('HEAD')
        repository.git('switch', '-q', 'main')

        await expect(squash(sideHash)).rejects.toThrow('not on the current branch')
    })

    it('refuses a merge commit', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '-m', 'Merge side', 'side')

        await expect(squash('HEAD')).rejects.toThrow("A merge commit can't be squashed")
    })

    it('refuses when a branch merged in also builds on the previous commit', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '-m', 'Merge side', 'side')
        const headHash = hashOf('HEAD')

        await expect(squash('HEAD^1')).rejects.toThrow('Another commit also builds on the previous commit')
        expect(hashOf('HEAD')).toBe(headHash)
    })

    it('refuses when a --no-ff merge has both commits as parents', async () => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')

        await expect(squash('HEAD^2')).rejects.toThrow('Another commit also builds on the previous commit')
    })

    it('refuses while a merge is stopped', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~1')
        commitFile('fourth.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        const headHash = hashOf('HEAD')

        await expect(squash('HEAD')).rejects.toThrow('Resolve the conflicts first')
        expect(hashOf('HEAD')).toBe(headHash)
    })

    it('has no details for the first commit', async () => {
        await expect(readSquashDetails(inRepository(), hashOf('HEAD~3'))).rejects.toThrow(
            'The first commit has no commit before it'
        )
    })

    it('says the previous commit is on the remote when the chosen one is not', async () => {
        repository.git('remote', 'add', 'origin', repository.path)
        repository.git('update-ref', 'refs/remotes/origin/main', 'HEAD~1')
        repository.git('branch', '-q', '--set-upstream-to=origin/main')

        expect((await readSquashDetails(inRepository(), hashOf('HEAD'))).pushedTo).toBe('origin')
    })

    it('offers both messages and lists what keeps the previous commit', async () => {
        repository.git('commit', '-q', '--amend', '-m', 'Fourth', '-m', 'Why.')
        repository.git('branch', 'holds-third-only', 'HEAD~1')

        expect(await readSquashDetails(inRepository(), hashOf('HEAD'))).toMatchObject({
            message: { summary: 'Third', description: 'Fourth\n\nWhy.' },
            previousHash: hashOf('HEAD~1'),
            previousSummary: 'Third',
            commitSummary: 'Fourth',
            parentHash: hashOf('HEAD~2'),
            keptBy: [],
            movableBranches: ['holds-third-only']
        })
    })
})
