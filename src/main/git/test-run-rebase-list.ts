// The hooks and helpers of the tests that run a rebase list.
import { afterEach, beforeAll, beforeEach, expect } from 'vitest'
import type { RebaseResult } from '../../shared/rebase-list'
import { includedGit } from './included-git'
import type { Git, GitRepository } from './run-git'
import { runRebaseList } from './run-rebase-list'
import {
    createRebaseTestRepository,
    tenLines,
    type RebaseTestRepository,
    type TestLine
} from './test-rebase-repository'
import { isolateGitEnvironment, testGitPath } from './test-repository'

export interface RebaseListRuns {
    inRepository(): GitRepository
    run(lines: TestLine[], movesOtherBranches?: boolean): Promise<RebaseResult>
    runClean(lines: TestLine[], movesOtherBranches?: boolean): Promise<RebaseResult>
    runWithGit(lines: TestLine[], movesOtherBranches?: boolean): Promise<RebaseResult>
    // The paths in a commit.
    files(revision?: string): string[]
    message(revision?: string): string
    parentSubjects(revision: string): string[]
}

// Gives each test a repository with one commit, First. `current` reads the test file's repository, which a test
// may replace, and `use` sets it.
export function setUpRebaseList(
    source: string,
    current: () => RebaseTestRepository,
    use: (repository: RebaseTestRepository) => void
): RebaseListRuns {
    let listGit: Git

    function inRepository(): GitRepository {
        const repository = current()
        return { ...listGit, repositoryPath: repository.path }
    }

    function run(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        const repository = current()
        return runRebaseList(inRepository(), repository.request(lines, movesOtherBranches))
    }

    // Runs the list and expects new commits made without git's rebase.
    async function runClean(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        const repository = current()
        const result = await run(lines, movesOtherBranches)
        expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
        expect(result.record.exactCommand).toContain('update-ref')
        expect(repository.git('status', '--porcelain')).toBe('')
        return result
    }

    async function runWithGit(lines: TestLine[], movesOtherBranches = false): Promise<RebaseResult> {
        const result = await run(lines, movesOtherBranches)
        expect(result.record.exactCommand).toContain(' rebase ')
        return result
    }

    function files(revision = 'HEAD'): string[] {
        const repository = current()
        return repository.git('ls-tree', '-r', '--name-only', revision).split('\n').filter(Boolean)
    }

    function message(revision = 'HEAD'): string {
        const repository = current()
        return repository.git('log', '-1', '--format=%B', revision).trimEnd()
    }

    function parentSubjects(revision: string): string[] {
        const repository = current()
        return repository.git('log', '-1', '--format=%P', revision).trim().split(' ').map(message)
    }

    beforeAll(async () => {
        isolateGitEnvironment()
        listGit = source === 'included' ? await includedGit(testGitPath()) : { gitPath: testGitPath() }
    })

    beforeEach(() => {
        const repository = createRebaseTestRepository()
        use(repository)
        repository.commitFile('notes.txt', tenLines(), 'First')
    })

    afterEach(() => {
        current().remove()
    })

    return { inRepository, run, runClean, runWithGit, files, message, parentSubjects }
}
