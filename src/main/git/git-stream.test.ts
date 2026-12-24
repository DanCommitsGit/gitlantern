import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { GitStream } from './git-stream'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('GitStream', () => {
    let repository: TestRepository

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
    })

    afterEach(() => {
        repository.remove()
    })

    it("rejects a request with git's message when git stops without answering", async () => {
        const stream = new GitStream({ gitPath: testGitPath(), repositoryPath: repository.path }, [
            'cat-file',
            '--no-such-flag'
        ])
        const request = stream.ask('HEAD\n', () => null)

        await expect(request).rejects.toThrow('no-such-flag')
        await expect(stream.ask('HEAD\n', () => null)).rejects.toThrow('no-such-flag')
        await stream.close()
    })
})
