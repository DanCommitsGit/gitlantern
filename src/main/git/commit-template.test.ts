import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { readCommitTemplate } from './commit-template'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readCommitTemplate', () => {
    let repository: TestRepository
    let gitPath: string

    function read(): ReturnType<typeof readCommitTemplate> {
        return readCommitTemplate({ gitPath, repositoryPath: repository.path })
    }

    beforeAll(() => {
        isolateGitEnvironment()
        gitPath = testGitPath()
    })

    beforeEach(() => {
        repository = createTestRepository()
    })

    afterEach(() => {
        repository.remove()
    })

    it('is null without commit.template', async () => {
        expect(await read()).toBeNull()
    })

    it('reads a template relative to the repository and leaves out comment lines', async () => {
        repository.writeFile(
            'template.txt',
            '# Say what changed\r\n[TICKET-]\r\n\r\nWhy:\r\n# Comment\r\nTesting:\r\n'
        )
        repository.git('config', 'commit.template', 'template.txt')

        expect(await read()).toEqual({ summary: '[TICKET-]', description: 'Why:\nTesting:' })
    })

    it('is null when the template file is missing', async () => {
        repository.git('config', 'commit.template', 'missing.txt')

        expect(await read()).toBeNull()
    })
})
