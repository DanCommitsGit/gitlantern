import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { join } from 'node:path'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('conflicts in a repository session', () => {
    let repository: TestRepository
    let session: RepositorySession

    // Leaves f.txt conflicted in its middle line.
    function makeConflict(command: 'merge' | 'cherry-pick' | 'revert'): void {
        repository.writeFile('f.txt', 'a\nb\nc\n')
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'Start')
        repository.git('switch', '-q', '-c', 'feature')
        repository.writeFile('f.txt', 'a\nfeature\nc\n')
        repository.git('commit', '-q', '-am', 'Change on feature')
        repository.git('switch', '-q', 'main')
        repository.writeFile('f.txt', 'a\nmain\nc\n')
        repository.git('commit', '-q', '-am', 'Change on main')
        const commandArguments = {
            merge: ['merge', 'feature'],
            'cherry-pick': ['cherry-pick', 'feature'],
            revert: ['revert', '--no-edit', 'HEAD']
        }[command]
        if (command === 'revert') {
            repository.writeFile('f.txt', 'a\nlater\nc\n')
            repository.git('commit', '-q', '-am', 'Change again')
            commandArguments[2] = 'HEAD~1'
        }
        expect(() => repository.git(...commandArguments)).toThrow()
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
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

    it('stages nothing while a conflicted file has markers, unless allowed', async () => {
        makeConflict('merge')

        await expect(session.stageFiles(['f.txt'], false)).resolves.toEqual({
            kind: 'has-conflict-markers',
            paths: ['f.txt']
        })
        await expect(session.stageAll(false)).resolves.toMatchObject({ kind: 'has-conflict-markers' })
        expect((await session.readStatus()).unstaged).toEqual([{ path: 'f.txt', status: 'U' }])

        await expect(session.stageFiles(['f.txt'], true)).resolves.toMatchObject({ kind: 'staged' })
        expect((await session.readStatus()).staged).toEqual([{ path: 'f.txt', status: 'M' }])
    })

    it('stages a resolved file and ignores marker-like lines in other files', async () => {
        makeConflict('merge')
        repository.writeFile('notes.md', 'Title\n=======\n')

        await session.writeConflictFile('f.txt', 'a\nboth\nc\n')

        await expect(session.stageAll(false)).resolves.toMatchObject({ kind: 'staged' })
        expect(repository.git('show', ':f.txt')).toBe('a\nboth\nc\n')
    })

    it('reads markers at the size the conflict-marker-size attribute sets', async () => {
        repository.writeFile('.gitattributes', 'f.txt conflict-marker-size=10\n')
        makeConflict('merge')

        const diff = await session.readDiff({ path: 'f.txt', status: 'U' }, false, false)

        expect(diff).toMatchObject({
            kind: 'conflict',
            conflict: { kind: 'text', markerSize: 10, ours: 'a\nmain\nc\n', theirs: 'a\nfeature\nc\n' }
        })
        repository.writeFile('f.txt', 'a\n<<<<<<< kept on purpose\nc\n')
        await expect(session.stageFiles(['f.txt'], false)).resolves.toMatchObject({ kind: 'staged' })
    })

    it('reads a file deleted on one side', async () => {
        makeConflict('merge')
        repository.git('merge', '--abort')
        repository.git('switch', '-q', 'feature')
        repository.git('rm', '-q', 'f.txt')
        repository.git('commit', '-q', '-m', 'Delete on feature')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git('merge', 'feature')).toThrow()

        const diff = await session.readDiff({ path: 'f.txt', status: 'U' }, false, false)

        expect(diff).toEqual({ kind: 'conflict', conflict: { kind: 'deleted', deletedBy: 'theirs' } })
    })

    it('refuses to write over a file without a conflict', async () => {
        makeConflict('merge')
        repository.writeFile('other.txt', 'x\n')

        await expect(session.writeConflictFile('other.txt', 'y\n')).rejects.toThrow('has no conflict')
        await expect(session.writeConflictFile('../outside.txt', 'y\n')).rejects.toThrow()
    })

    it('gives the full path to open only for a file with a conflict', async () => {
        makeConflict('merge')
        repository.writeFile('other.txt', 'x\n')

        await expect(session.conflictFilePath('f.txt')).resolves.toBe(join(repository.path, 'f.txt'))
        await expect(session.conflictFilePath('other.txt')).rejects.toThrow('has no conflict')
    })

    it('names the sides of each operation', async () => {
        makeConflict('merge')
        expect((await session.readStatus()).operation).toMatchObject({
            kind: 'merge',
            oursName: 'main',
            theirsName: 'feature'
        })
        repository.git('merge', '--abort')

        repository.git('switch', '-q', 'feature')
        expect(() => repository.git('rebase', 'main')).toThrow()
        expect((await session.readStatus()).operation).toMatchObject({
            kind: 'rebase',
            oursName: 'main',
            theirsName: 'feature'
        })
    })

    it.each(['cherry-pick', 'revert'] as const)('reads a stopped %s', async (command) => {
        makeConflict(command)

        expect((await session.readStatus()).operation).toMatchObject({ kind: command, oursName: 'main' })
    })

    it('reads where a rebase stopped, its message and the files changed since', async () => {
        makeConflict('merge')
        repository.git('merge', '--abort')
        repository.git('switch', '-q', 'feature')
        expect(() => repository.git('rebase', 'main')).toThrow()

        expect((await session.readStatus()).operation).toMatchObject({
            stoppedAt: { summary: 'Change on feature' },
            message: { summary: 'Change on feature', description: '' },
            changedSinceStopCount: 0
        })
        repository.writeFile('f.txt', 'a\nboth\nc\n')
        expect((await session.readStatus()).operation).toMatchObject({ changedSinceStopCount: 1 })
    })

    it('continues a merge with the message given', async () => {
        makeConflict('merge')
        await session.writeConflictFile('f.txt', 'a\nboth\nc\n')
        await session.stageFiles(['f.txt'], false)

        const result = await session.continueOperation('Merge feature', 'Kept both lines.')

        expect(result).toMatchObject({ record: { exitCode: 0 }, hasNewConflicts: false })
        expect((await session.readStatus()).operation).toBeNull()
        expect(repository.git('log', '-1', '--format=%B')).toBe('Merge feature\n\nKept both lines.\n\n')
    })

    it('tells new conflicts apart from a failure when a rebase stops again', async () => {
        makeConflict('merge')
        repository.git('merge', '--abort')
        repository.git('switch', '-q', 'feature')
        repository.writeFile('f.txt', 'a\nfeature again\nc\n')
        repository.git('commit', '-q', '-am', 'Change feature again')
        expect(() => repository.git('rebase', 'main')).toThrow()
        await session.writeConflictFile('f.txt', 'a\nboth\nc\n')
        await session.stageFiles(['f.txt'], false)

        const result = await session.continueOperation('Change on feature', '')

        expect(result.hasNewConflicts).toBe(true)
        expect((await session.readStatus()).operation).toMatchObject({
            kind: 'rebase',
            stoppedAt: { summary: 'Change feature again' }
        })
    })

    it('aborts the operation', async () => {
        makeConflict('cherry-pick')

        await expect(session.abortOperation()).resolves.toMatchObject({ exitCode: 0 })
        expect((await session.readStatus()).operation).toBeNull()
        await expect(session.abortOperation()).rejects.toThrow('No merge')
    })
})
