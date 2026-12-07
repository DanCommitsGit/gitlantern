import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('resetting the current branch', () => {
    let repository: TestRepository
    let session: RepositorySession
    let firstHash: string

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // main has two commits; the second changes notes.txt. notes.txt is then changed again, staged, and changed once
    // more, and scratch.txt is untracked.
    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'first\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'First')
        firstHash = repository.git('rev-parse', 'HEAD').trim()
        repository.writeFile('notes.txt', 'second\n')
        repository.git('commit', '-aqm', 'Second')
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        repository.writeFile('scratch.txt', 'scratch\n')

        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        repository.remove()
    })

    it('moves the branch and keeps the commits after it staged with a soft reset', async () => {
        const record = await session.resetBranch({ mode: 'soft', commitHash: firstHash })

        expect(record).toMatchObject({
            typedCommand: `git reset --soft ${firstHash.slice(0, 7)}`,
            exitCode: 0
        })
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(firstHash)
        expect(repository.git('show', ':notes.txt')).toBe('staged\n')
        expect(repository.git('diff', '--cached', '--name-only').trim()).toBe('notes.txt')
    })

    it('moves the branch and unstages everything with a mixed reset', async () => {
        const record = await session.resetBranch({ mode: 'mixed', commitHash: firstHash })

        expect(record.exitCode).toBe(0)
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(firstHash)
        expect(repository.git('diff', '--cached', '--name-only')).toBe('')
        expect(repository.git('show', ':notes.txt')).toBe('first\n')
    })

    it('matches the files to the commit with a hard reset, and leaves untracked files', async () => {
        const record = await session.resetBranch({ mode: 'hard', commitHash: firstHash })

        expect(record.exitCode).toBe(0)
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(firstHash)
        expect(repository.git('status', '--porcelain').trim()).toBe('?? scratch.txt')
    })

    it('undoes the last commit and keeps its changes staged', async () => {
        const record = await session.softResetLastCommit()

        expect(record).toMatchObject({ typedCommand: 'git reset --soft HEAD~1', exitCode: 0 })
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(firstHash)
        expect(repository.git('show', ':notes.txt')).toBe('staged\n')
    })

    it('does not undo the first commit', async () => {
        await session.resetBranch({ mode: 'hard', commitHash: firstHash })

        const record = await session.softResetLastCommit()

        expect(record.exitCode).not.toBe(0)
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(firstHash)
    })
})
