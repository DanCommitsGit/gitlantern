import { writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, expect, it } from 'vitest'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from '../git/test-repository'
import { readCheckpoint } from './checkpoint'

beforeAll(isolateGitEnvironment)

let repository: TestRepository
beforeEach(() => {
    repository = createTestRepository()
})
afterEach(() => repository.remove())

it('reads the index and the files while another program holds the index lock', async () => {
    repository.writeFile('notes.txt', 'staged\n')
    repository.git('add', 'notes.txt')
    const indexTree = repository.git('write-tree').trim()
    repository.writeFile('notes.txt', 'edited since\n')
    writeFileSync(join(repository.path, '.git', 'index.lock'), '')

    const checkpoint = await readCheckpoint(
        { gitPath: testGitPath(), repositoryPath: repository.path },
        {
            branches: false,
            tags: false,
            stashes: false,
            index: true,
            remoteSettings: false,
            files: { allTracked: true, paths: [] }
        }
    )
    expect(checkpoint.indexTree).toBe(indexTree)
    expect(repository.git('show', `${checkpoint.fileTree}:notes.txt`)).toBe('edited since\n')
})
