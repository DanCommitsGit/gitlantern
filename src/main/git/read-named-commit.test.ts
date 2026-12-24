import { afterEach, beforeAll, describe, expect, it } from 'vitest'
import { readNamedCommit } from './read-named-commit'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './test-repository'

describe('readNamedCommit', () => {
    let repository: TestRepository | undefined
    beforeAll(() => isolateGitEnvironment())
    afterEach(() => repository?.remove())

    it('finds a commit by branch or by hash, and nothing by a branch named like a hash', async () => {
        repository = createTestRepository()
        repository.git('config', 'user.name', 'Test')
        repository.git('config', 'user.email', 'test@example.com')
        repository.git('commit', '--allow-empty', '-qm', 'First')
        const commitHash = repository.git('rev-parse', 'HEAD').trim()
        const named = { commitHash, shortHash: commitHash.slice(0, 7), summary: 'First' }
        const lookalike = commitHash.startsWith('dead') ? 'beef' : 'dead'
        repository.git('branch', lookalike)
        const git = { gitPath: testGitPath(), repositoryPath: repository.path }

        expect(await readNamedCommit(git, { kind: 'branch', name: lookalike })).toEqual(named)
        expect(await readNamedCommit(git, { kind: 'commit', name: commitHash.slice(0, 8) })).toEqual(named)
        expect(await readNamedCommit(git, { kind: 'commit', name: lookalike })).toBeNull()
        expect(await readNamedCommit(git, { kind: 'branch', name: 'gone' })).toBeNull()
    })
})
