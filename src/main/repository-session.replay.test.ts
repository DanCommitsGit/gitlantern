import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('cherry-picking and reverting commits', () => {
    let repository: TestRepository
    let session: RepositorySession
    let otherHash: string

    function headFile(path: string): string {
        return repository.git('show', `HEAD:${path}`)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // "other" adds added.txt and, in its second commit, sets notes.txt to a version that conflicts with main's.
    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'base\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Add notes')
        repository.git('switch', '-qc', 'other')
        repository.writeFile('added.txt', 'added\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Add added')
        repository.writeFile('notes.txt', 'other\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Change notes on other')
        otherHash = repository.git('rev-parse', 'HEAD').trim()
        repository.git('switch', '-q', 'main')
        repository.writeFile('notes.txt', 'main\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Change notes on main')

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

    it('cherry-picks a commit onto the current branch', async () => {
        const addedHash = repository.git('rev-parse', 'other~1').trim()

        const result = await session.replayCommit('cherry-pick', addedHash)

        expect(result.record).toMatchObject({
            typedCommand: `git cherry-pick ${addedHash.slice(0, 7)}`,
            exitCode: 0
        })
        expect(result).toMatchObject({ isStopped: false, hasConflicts: false })
        expect(headFile('added.txt')).toBe('added\n')
        expect(repository.git('log', '-1', '--format=%s').trim()).toBe('Add added')
    })

    it('reverts a commit without opening an editor', async () => {
        const mainHash = repository.git('rev-parse', 'HEAD').trim()

        const result = await session.replayCommit('revert', mainHash)

        expect(result.record).toMatchObject({
            typedCommand: `git revert --no-edit ${mainHash.slice(0, 7)}`,
            exitCode: 0
        })
        expect(headFile('notes.txt')).toBe('base\n')
        expect(repository.git('log', '-1', '--format=%s').trim()).toBe('Revert "Change notes on main"')
    })

    it('reports a cherry-pick that stopped on a conflict, and aborts it', async () => {
        const result = await session.replayCommit('cherry-pick', otherHash)

        expect(result.record.exitCode).not.toBe(0)
        expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
        expect(result.record.output).toContain('conflict')

        const abort = await session.abortCommitReplay('cherry-pick')

        expect(abort).toMatchObject({ typedCommand: 'git cherry-pick --abort', exitCode: 0 })
        expect(headFile('notes.txt')).toBe('main\n')
        expect(repository.git('status', '--porcelain')).toBe('')
    })

    it('reports a revert that stopped on a conflict, and aborts it', async () => {
        repository.writeFile('notes.txt', 'later\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Change notes again')
        const mainHash = repository.git('rev-parse', 'HEAD~1').trim()

        const result = await session.replayCommit('revert', mainHash)

        expect(result).toMatchObject({ isStopped: true, hasConflicts: true })

        await session.abortCommitReplay('revert')

        expect(headFile('notes.txt')).toBe('later\n')
        expect(repository.git('status', '--porcelain')).toBe('')
    })

    it('does not report a stop when git refuses before starting', async () => {
        repository.writeFile('notes.txt', 'changed but not committed\n')

        const result = await session.replayCommit('cherry-pick', otherHash)

        expect(result.record.exitCode).not.toBe(0)
        expect(result).toMatchObject({ isStopped: false, hasConflicts: false })
    })
})
