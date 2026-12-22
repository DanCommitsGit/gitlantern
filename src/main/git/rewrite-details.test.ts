import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readRewriteBlocks, readRewriteDetails } from './rewrite-details'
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
            keptBy: []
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
        repository.git('tag', '-a', '-m', 'Release', 'v1.2')

        expect((await readRewriteDetails(inRepository(), headHash())).keptBy).toEqual(['fix', 'v1.2'])
    })

    it('says a commit that is not in HEAD is not on the current branch', async () => {
        repository.git('switch', '-q', '-c', 'side')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Side')
        const sideHash = headHash()
        repository.git('switch', '-q', 'main')

        expect(await readRewriteBlocks(inRepository(), sideHash)).toEqual({
            reword: 'not-on-current-branch'
        })
        expect(await readRewriteBlocks(inRepository(), headHash())).toEqual({ reword: null })
    })
})
