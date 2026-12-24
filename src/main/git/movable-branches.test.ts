import { rmSync } from 'node:fs'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { moveHeadAction } from '../../shared/rewrite-actions'
import { readGitSwitch } from './git-switch'
import { readRewriteDetails } from './rewrite-details'
import { rewordCommit } from './reword-commit'
import { runAction } from './run-action'
import type { GitRepository } from './run-git'
import { squashCommit } from './squash-commit'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('moving other branches with rewritten commits', () => {
    let repository: TestRepository
    let worktreePath: string

    function inRepository(): GitRepository {
        return { gitPath: testGitPath(), repositoryPath: repository.path }
    }

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    function commit(summary: string): void {
        repository.writeFile(`${summary}.txt`, `${summary}\n`)
        repository.git('add', '.')
        repository.git('commit', '-qm', summary)
    }

    async function rewordSecond(movesOtherBranches: boolean): Promise<void> {
        const result = await rewordCommit(inRepository(), {
            commitHash: hashOf('HEAD~1'),
            headHash: hashOf('HEAD'),
            message: { summary: 'Second, reworded', description: '' },
            movesOtherBranches
        })
        expect(result.record.exitCode).toBe(0)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // `second` and `third` point at commits of main. `first` is below them, `ahead` has a commit of its own,
    // `elsewhere` is checked out in another worktree and `alias` is a symbolic ref.
    beforeEach(() => {
        repository = createTestRepository()
        commit('First')
        repository.git('branch', 'first')
        commit('Second')
        repository.git('branch', 'second')
        repository.git('switch', '-q', '-c', 'ahead')
        commit('Ahead')
        repository.git('switch', '-q', 'main')
        commit('Third')
        repository.git('branch', 'third')
        worktreePath = `${repository.path}-elsewhere`
        repository.git('worktree', 'add', '-q', '-b', 'elsewhere', worktreePath, 'HEAD')
        repository.git('symbolic-ref', 'refs/heads/alias', 'refs/heads/second')
    })

    afterEach(() => {
        rmSync(worktreePath, { recursive: true, force: true })
        repository.remove()
    })

    it('offers only the branches it can move, and lists the rest as keeping the commit', async () => {
        repository.git('config', 'rebase.updateRefs', 'true')

        const details = await readRewriteDetails(inRepository(), hashOf('HEAD~1'))

        expect(details.movableBranches).toEqual(['second', 'third'])
        expect(details.keptBy).toEqual(['ahead', 'alias', 'elsewhere'])
        expect(details.movesBranchesByDefault).toBe(true)
    })

    it('moves the movable branches with HEAD and leaves the others', async () => {
        const unmoved = ['first', 'ahead', 'elsewhere'].map(hashOf)

        await rewordSecond(true)

        expect(hashOf('second')).toBe(hashOf('HEAD~1'))
        expect(hashOf('third')).toBe(hashOf('HEAD'))
        expect(['first', 'ahead', 'elsewhere'].map(hashOf)).toEqual(unmoved)
        expect(repository.git('reflog', '-1', '--format=%gs', 'third').trim()).toBe(
            'reword: Second, reworded'
        )
        expect(repository.git('reflog', '-1', '--format=%gs', 'HEAD').trim()).toBe('reword: Second, reworded')
    })

    it('leaves every branch when not asked to move any', async () => {
        const unmoved = ['second', 'third'].map(hashOf)

        await rewordSecond(false)

        expect(['second', 'third'].map(hashOf)).toEqual(unmoved)
    })

    it('moves the movable branches when HEAD is detached', async () => {
        repository.git('switch', '-q', '--detach')

        await rewordSecond(true)

        expect(hashOf('third')).toBe(hashOf('HEAD'))
        expect(hashOf('main')).toBe(hashOf('HEAD'))
    })

    it('moves a branch at the commit squashed into', async () => {
        await squashCommit(inRepository(), {
            commitHash: hashOf('HEAD~1'),
            headHash: hashOf('HEAD'),
            message: { summary: 'First and second', description: '' },
            movesOtherBranches: true
        })

        expect(hashOf('first')).toBe(hashOf('HEAD~1'))
        expect(hashOf('second')).toBe(hashOf('HEAD~1'))
    })

    it('moves nothing when a branch is no longer where it was', async () => {
        const before = ['HEAD', 'second'].map(hashOf)

        const record = await runAction(
            inRepository(),
            moveHeadAction({
                typedArguments: ['rebase'],
                reflogMessage: 'reword: Test',
                oldHeadHash: hashOf('HEAD'),
                newHeadHash: hashOf('first'),
                branchMoves: [{ name: 'second', oldHash: hashOf('first'), newHash: hashOf('HEAD') }]
            })
        )

        expect(record.exitCode).not.toBe(0)
        expect(['HEAD', 'second'].map(hashOf)).toEqual(before)
    })

    it.each([
        [null, false, false],
        [null, true, true],
        ['true', false, true],
        ['false', true, false]
    ])('reads git setting %s, with fallback %s, as %s', async (value, fallback, expected) => {
        if (value !== null) repository.git('config', 'rebase.updateRefs', value)

        expect(await readGitSwitch(inRepository(), 'rebase.updateRefs', fallback)).toBe(expected)
    })
})
