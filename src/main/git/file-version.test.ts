import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readFileVersion } from './file-version'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readFileVersion', () => {
    let repository: TestRepository
    const read = (
        commitHash: string,
        path: string,
        fromParent: boolean
    ): ReturnType<typeof readFileVersion> =>
        readFileVersion(
            { gitPath: testGitPath(), repositoryPath: repository.path },
            commitHash,
            path,
            fromParent
        )
    const headHash = (revision = 'HEAD'): string => repository.git('rev-parse', revision).trim()

    beforeAll(isolateGitEnvironment)

    beforeEach(() => {
        repository = createTestRepository()
        repository.writeFile('src/app.ts', 'one\n')
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'first')
        repository.git('rm', '-q', 'src/app.ts')
        repository.git('commit', '-q', '-m', 'second')
    })

    afterEach(() => repository.remove())

    it('reads a file as it was in a commit', async () => {
        const version = await read(headHash('HEAD^'), 'src/app.ts', false)
        expect(version.contents.toString()).toBe('one\n')
        expect(version.shortHash).toBe(headHash('HEAD^').slice(0, 7))
    })

    it("reads a deleted file from the commit's parent, named by the parent's hash", async () => {
        const version = await read(headHash(), 'src/app.ts', true)
        expect(version.contents.toString()).toBe('one\n')
        expect(version.shortHash).toBe(headHash('HEAD^').slice(0, 7))
    })

    it("fails with git's message for a file the commit doesn't have", async () => {
        await expect(read(headHash(), 'src/app.ts', false)).rejects.toThrow(/src\/app\.ts/)
    })
})
