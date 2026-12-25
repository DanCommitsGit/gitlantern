import { statSync, utimesSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import { withIndexCopy } from './temporary-index'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

beforeAll(isolateGitEnvironment)

let repository: TestRepository
beforeEach(() => {
    repository = createTestRepository()
})
afterEach(() => repository.remove())

it('never gives the copy a newer time than the index, so git still finds an edit made in the same moment', async () => {
    repository.writeFile('notes.txt', 'one\n')
    repository.git('add', 'notes.txt')
    const indexPath = join(repository.path, '.git', 'index')
    const past = new Date('2020-01-02T03:04:05Z')
    utimesSync(indexPath, past, past)

    const copied = await withIndexCopy(
        { gitPath: testGitPath(), repositoryPath: repository.path },
        async (copy) => statSync(copy).mtime.getTime()
    )
    expect(copied).toBeLessThanOrEqual(past.getTime())
    expect(copied).toBeGreaterThan(past.getTime() - 1000)
})

it('works in a repository that has no index yet', async () => {
    const result = await withIndexCopy(
        { gitPath: testGitPath(), repositoryPath: repository.path },
        async () => 'worked'
    )
    expect(result).toBe('worked')
})
