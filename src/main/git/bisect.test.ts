import { mkdtempSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Bisect } from '../../shared/repository-types'
import { readBisect } from './bisect'
import { includedGit } from './included-git'
import { runGit, type Git } from './run-git'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe.each(['included', 'installed'])('readBisect with the %s git', (source) => {
    let git: Git
    let repository: TestRepository
    // Oldest first.
    let hashes: string[]

    beforeAll(async () => {
        isolateGitEnvironment()
        git = source === 'included' ? await includedGit(testGitPath()) : { gitPath: testGitPath() }
    })

    beforeEach(() => {
        repository = createTestRepository()
        hashes = []
        for (let i = 1; i <= 8; i++) {
            repository.writeFile(i % 2 === 0 ? 'other.txt' : "it's app.txt", `${i}\n`)
            repository.git('add', '.')
            repository.git('commit', '-qm', `Commit ${i}`)
            hashes.push(repository.git('rev-parse', 'HEAD').trim())
        }
    })

    afterEach(() => repository.remove())

    async function bisect(path: string, ...gitArguments: string[]): Promise<void> {
        // git exits with 2 once only skipped commits are left.
        await runGit({ ...git, repositoryPath: path, gitArguments: ['bisect', ...gitArguments] })
    }

    function read(path = repository.path): Promise<Bisect | null> {
        return readBisect({ ...git, repositoryPath: path })
    }

    function numberOf(commitHash: string): number {
        return hashes.indexOf(commitHash.trim()) + 1
    }

    /** Marks commits, bad from `firstBad` on, until the answer is there. */
    async function search(firstBad: number, path = repository.path): Promise<Bisect> {
        for (let i = 0; i < 10; i++) {
            const state = (await read(path))!
            if (state.step !== 'test') return state
            const head = repository.git('-C', path, 'rev-parse', 'HEAD')
            await bisect(path, numberOf(head) >= firstBad ? state.badTerm : state.goodTerm)
        }
        throw new Error('The bisect did not end')
    }

    it('reads nothing while no bisect runs', async () => {
        expect(await read()).toBeNull()
    })

    it('says which marks are missing, with the checked out commit', async () => {
        await bisect(repository.path, 'start')
        const commit = { summary: 'Commit 8' }
        expect(await read()).toMatchObject({ step: 'mark', missing: 'both', commit, markedAs: null })
        await bisect(repository.path, 'bad')
        expect(await read()).toMatchObject({ step: 'mark', missing: 'good', commit, markedAs: 'bad' })
        await bisect(repository.path, 'reset')
        await bisect(repository.path, 'start')
        await bisect(repository.path, 'good', hashes[0])
        expect(await read()).toMatchObject({ step: 'mark', missing: 'bad', commit, markedAs: null })
    })

    it('finds the first bad commit', async () => {
        await bisect(repository.path, 'start', 'HEAD', hashes[0])
        expect(await read()).toMatchObject({ step: 'test', stepsLeft: 2 })
        expect(await search(5)).toMatchObject({ step: 'found', commitHash: hashes[4] })
    })

    it('names the checked out commit when it was checked out by hand', async () => {
        await bisect(repository.path, 'start', 'HEAD', hashes[0])
        repository.git('checkout', '-q', hashes[6])
        expect(await read()).toMatchObject({ step: 'test', commit: { summary: 'Commit 7' } })
    })

    it('still reads the bisect when the branch it started on is gone', async () => {
        repository.git('checkout', '-q', '-b', 'short-lived')
        await bisect(repository.path, 'start', 'HEAD', hashes[0])
        repository.git('update-ref', '-d', 'refs/heads/short-lived')
        expect(await read()).toMatchObject({ step: 'test', hasCommitsOnNoBranch: false })
    })

    it('uses the terms the bisect started with', async () => {
        await bisect(repository.path, 'start', '--term-new=fixed', '--term-old=broken')
        await bisect(repository.path, 'fixed')
        await bisect(repository.path, 'broken', hashes[0])
        expect(await read()).toMatchObject({ step: 'test', goodTerm: 'broken', badTerm: 'fixed' })
        expect(await search(3)).toMatchObject({ step: 'found', commitHash: hashes[2] })
    })

    it('counts the commits when only skipped ones are left', async () => {
        await bisect(repository.path, 'start', hashes[3], hashes[0])
        await bisect(repository.path, 'skip', hashes[1], hashes[2])
        expect(await read()).toMatchObject({ step: 'undecided', commitCount: 3 })
    })

    it('follows the paths the bisect started with', async () => {
        await bisect(repository.path, 'start', 'HEAD', hashes[0], '--', "it's app.txt")
        expect(await search(4)).toMatchObject({ step: 'found', commitHash: hashes[4] })
    })

    it('has no commit to test when one is marked both ways', async () => {
        await bisect(repository.path, 'start')
        await bisect(repository.path, 'bad')
        await bisect(repository.path, 'good')
        expect(await read()).toMatchObject({ step: 'stuck' })
    })

    it('has no commit to test when the merge base is bad', async () => {
        repository.git('checkout', '-q', '-b', 'side', hashes[1])
        repository.git('commit', '-qm', 'Side', '--allow-empty')
        await bisect(repository.path, 'start', 'side', hashes[7])
        await bisect(repository.path, 'bad')
        expect(await read()).toMatchObject({ step: 'stuck' })
    })

    it('reads paths with a quote and an exclamation mark', async () => {
        repository.writeFile("wow!'s.txt", 'first\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Wow')
        repository.git('commit', '-qm', 'Empty', '--allow-empty')
        await bisect(repository.path, 'start', 'HEAD', hashes[0], '--', "wow!'s.txt")
        await bisect(repository.path, 'bad')
        expect(await read()).toMatchObject({ step: 'found', commit: { summary: 'Wow' } })
    })

    it('sees a commit on no branch that was marked before HEAD moved on', async () => {
        await bisect(repository.path, 'start', 'HEAD', hashes[0])
        repository.git('commit', '-qm', 'Try a fix', '--allow-empty')
        await bisect(repository.path, 'bad')
        repository.git('checkout', '-q', hashes[2])
        expect(await read()).toMatchObject({ hasCommitsOnNoBranch: true })
    })

    it('sees a commit made during the bisect, which no branch holds', async () => {
        await bisect(repository.path, 'start', 'HEAD', hashes[0])
        expect(await read()).toMatchObject({ hasCommitsOnNoBranch: false })
        repository.git('commit', '-qm', 'Try a fix', '--allow-empty')
        expect(await read()).toMatchObject({ hasCommitsOnNoBranch: true })
    })

    it('tests a merge base before the answer', async () => {
        repository.git('checkout', '-q', '-b', 'side', hashes[1])
        repository.git('commit', '-qm', 'Side', '--allow-empty')
        await bisect(repository.path, 'start', hashes[2], 'side')
        expect(await read()).toMatchObject({ step: 'test', commit: { summary: 'Commit 2' } })
    })

    it('reads the bisect of a linked worktree alone', async () => {
        const folder = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern-worktree-')))
        const linked = join(folder, 'linked')
        repository.git('worktree', 'add', '-q', '--detach', linked)
        await bisect(linked, 'start', 'HEAD', hashes[0])
        expect(await read()).toBeNull()
        expect(await read(linked)).toMatchObject({ step: 'test' })
        expect(await search(7, linked)).toMatchObject({ step: 'found', commitHash: hashes[6] })
        rmSync(folder, { recursive: true, force: true, maxRetries: 5 })
    })
})
