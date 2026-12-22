import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readStashFiles } from './stash-files'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readStashFiles', () => {
    let repository: TestRepository

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.writeFile('changed.txt', 'one\n')
        repository.writeFile('deleted.txt', 'one\n')
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'First')
    })

    afterEach(() => {
        repository.remove()
    })

    function read(): ReturnType<typeof readStashFiles> {
        const hash = repository.git('rev-parse', 'stash@{0}').trim()
        return readStashFiles({ gitPath: testGitPath(), repositoryPath: repository.path }, hash)
    }

    it('lists untracked files after the tracked ones, with the commit that holds them', async () => {
        repository.writeFile('changed.txt', 'two\n')
        repository.git('rm', '-q', 'deleted.txt')
        repository.writeFile('new.txt', 'new\n')
        repository.git('stash', 'push', '-q', '--include-untracked')

        expect(await read()).toEqual({
            files: [
                { status: 'M', path: 'changed.txt' },
                { status: 'D', path: 'deleted.txt' },
                { status: '?', path: 'new.txt' }
            ],
            untrackedCommitHash: repository.git('rev-parse', 'stash@{0}^3').trim()
        })
    })

    it('has no untracked commit for a stash of tracked files', async () => {
        repository.writeFile('changed.txt', 'two\n')
        repository.git('stash', 'push', '-q')

        expect(await read()).toEqual({
            files: [{ status: 'M', path: 'changed.txt' }],
            untrackedCommitHash: null
        })
    })
})
