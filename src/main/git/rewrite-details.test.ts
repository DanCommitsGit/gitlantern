import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { REWRITE_KINDS } from '../../shared/rewrite-blocks'
import { readRewriteBlock, readRewriteDetails } from './rewrite-details'
import type { GitRepository } from './run-git'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('reading about a commit before rewriting it', () => {
    let remote: ReturnType<typeof createBareRemote>
    let repository: TestRepository

    function inRepository(): GitRepository {
        return { gitPath: testGitPath(), repositoryPath: repository.path }
    }

    function headHash(): string {
        return repository.git('rev-parse', 'HEAD').trim()
    }

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        remote = createBareRemote()
        repository = createTestRepository()
        repository.git('remote', 'add', 'origin', remote.path)
        repository.git('commit', '-q', '--allow-empty', '-m', 'First', '-m', 'Why.')
        repository.git('push', '-q', '-u', 'origin', 'main')
    })

    afterEach(() => {
        repository.remove()
        remote.remove()
    })

    it('gives the whole message, HEAD and the remote that has the commit', async () => {
        expect(await readRewriteDetails(inRepository(), headHash())).toEqual({
            message: { summary: 'First', description: 'Why.' },
            headHash: headHash(),
            parentHash: null,
            hasMerge: false,
            pushedTo: 'origin',
            keptBy: [],
            movableBranches: [],
            movesBranchesByDefault: false
        })
    })

    it("doesn't count a new branch's older commits as pushed", async () => {
        repository.git('switch', '-q', '--no-track', '-c', 'feature', 'origin/main')

        expect((await readRewriteDetails(inRepository(), headHash())).pushedTo).toBeNull()
    })

    it('counts a commit on the push branch as pushed', async () => {
        repository.git('switch', '-q', '--no-track', '-c', 'feature', 'origin/main')
        repository.git('config', 'push.default', 'current')
        repository.git('push', '-q', 'origin', 'feature')

        expect((await readRewriteDetails(inRepository(), headHash())).pushedTo).toBe('origin')
    })

    it('names the other branches and tags that keep the commit', async () => {
        repository.git('branch', 'fix')
        repository.git('switch', '-q', 'fix')
        repository.git('commit', '-q', '--allow-empty', '-m', 'On top')
        repository.git('switch', '-q', 'main')
        repository.git('tag', '-a', '-m', 'Release', 'v1.2')

        expect((await readRewriteDetails(inRepository(), headHash())).keptBy).toEqual(['fix', 'v1.2'])
    })

    it('says a commit that is not in HEAD is not on the current branch', async () => {
        repository.git('switch', '-q', '-c', 'side')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Side')
        const sideHash = headHash()
        repository.git('switch', '-q', 'main')

        for (const kind of REWRITE_KINDS) {
            expect(await readRewriteBlock(inRepository(), kind, sideHash)).toBe('not-on-current-branch')
        }
        expect(await readRewriteBlock(inRepository(), 'reword', headHash())).toBeNull()
        expect(await readRewriteBlock(inRepository(), 'squash', headHash())).toBe('first-commit')
        expect(await readRewriteBlock(inRepository(), 'drop', headHash())).toBe('only-commit')
        expect(await readRewriteBlock(inRepository(), 'rebase', headHash())).toBeNull()
    })

    it('lets a commit be reworded when it can not be squashed', async () => {
        repository.git('switch', '-q', '-c', 'side')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')

        expect(await readRewriteBlock(inRepository(), 'reword', headHash())).toBeNull()
        expect(await readRewriteBlock(inRepository(), 'squash', headHash())).toBe('merge-commit')
        expect(await readRewriteBlock(inRepository(), 'drop', headHash())).toBe('merge-commit')
        expect(await readRewriteBlock(inRepository(), 'drop', hashOf('HEAD^1'))).toBeNull()
    })
})
