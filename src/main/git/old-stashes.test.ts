import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readOldStashes } from './old-stashes'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readOldStashes', () => {
    let repository: TestRepository

    function stash(message: string, ...options: string[]): void {
        repository.writeFile('notes.txt', `${message}\n`)
        repository.git('stash', 'push', '-q', ...options, '-m', message)
    }

    async function subjects(): Promise<string[]> {
        const location = { gitPath: testGitPath(), repositoryPath: repository.path }
        return (await readOldStashes(location)).stashes.map((commit) => commit.subject).sort()
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'first\n')
        repository.git('add', '--', 'notes.txt')
        repository.git('commit', '-qm', 'Add notes')
    })

    afterEach(() => {
        repository.remove()
    })

    it('is empty while every stash is still in the list', async () => {
        stash('Kept')

        expect(await subjects()).toEqual([])
    })

    it('finds a dropped stash and a popped one', async () => {
        stash('Dropped')
        repository.git('stash', 'drop', '-q')
        stash('Popped')
        repository.git('stash', 'pop', '-q')

        expect(await subjects()).toEqual(['On main: Dropped', 'On main: Popped'])
    })

    it('lists a stash with untracked files once, without the commits git made to hold its parts', async () => {
        repository.writeFile('new.txt', 'untracked\n')
        stash('With a new file', '--include-untracked')
        repository.git('stash', 'drop', '-q')

        expect(await subjects()).toEqual(['On main: With a new file'])
    })

    it('leaves out a lost commit and a lost merge', async () => {
        repository.git('switch', '-qc', 'side')
        repository.writeFile('side.txt', 'side\n')
        repository.git('add', '--', 'side.txt')
        repository.git('commit', '-qm', 'Add side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
        repository.git('branch', '-qD', 'side')
        repository.git('reset', '-q', '--hard', 'HEAD~1')
        repository.git('reflog', 'expire', '--expire=now', '--all')

        expect(await subjects()).toEqual([])
    })
})
