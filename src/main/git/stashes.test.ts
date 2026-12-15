import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { parseStashSubject } from '../../shared/stash-subject'
import { readStashes } from './stashes'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('parseStashSubject', () => {
    it('drops the branch prefix of a stash made with a message', () => {
        expect(parseStashSubject('On main: Fix login form')).toEqual({
            message: 'Fix login form',
            branchName: 'main'
        })
    })

    it('keeps the commit of a stash made without a message', () => {
        expect(parseStashSubject('WIP on feature/search: 1a2b3c4 Add search')).toEqual({
            message: 'WIP 1a2b3c4 Add search',
            branchName: 'feature/search'
        })
    })

    it('records no branch for a detached HEAD', () => {
        expect(parseStashSubject('On (no branch): Try this')).toEqual({
            message: 'Try this',
            branchName: null
        })
    })

    it("keeps a subject git didn't write as it is", () => {
        expect(parseStashSubject('autostash')).toEqual({ message: 'autostash', branchName: null })
    })
})

describe('readStashes', () => {
    let repository: TestRepository

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'one\n')
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'First')
    })

    afterEach(() => {
        repository.remove()
    })

    it('lists nothing when there are no stashes', async () => {
        expect(await readStashes({ gitPath: testGitPath(), repositoryPath: repository.path })).toEqual([])
    })

    it('lists the newest stash first', async () => {
        repository.writeFile('notes.txt', 'two\n')
        repository.git('stash', 'push', '-q', '-m', 'older')
        repository.writeFile('notes.txt', 'three\n')
        repository.git('stash', 'push', '-q')

        const stashes = await readStashes({ gitPath: testGitPath(), repositoryPath: repository.path })

        expect(stashes.map((stash) => [stash.index, stash.message, stash.branchName])).toEqual([
            [0, expect.stringMatching(/^WIP [0-9a-f]+ First$/), 'main'],
            [1, 'older', 'main']
        ])
        expect(stashes[0].hash).toBe(repository.git('rev-parse', 'stash@{0}').trim())
        expect(stashes[0].authorName).toBe('Test Author')
    })
})
