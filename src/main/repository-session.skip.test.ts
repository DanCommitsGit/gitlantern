import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Operation } from '../shared/repository-types'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import { sedTodoEditor } from './git/test-todo-editor'

// Ten lines, with line 5 replaced.
function notes(fifth: string): string {
    return Array.from({ length: 10 }, (_, index) => `${index === 4 ? fifth : index + 1}\n`).join('')
}

describe('skipping a commit in a session', () => {
    let repository: TestRepository
    let session: RepositorySession

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    function commitFile(path: string, contents: string, summary: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
        repository.git('commit', '-qm', summary)
    }

    function subjects(): string {
        return repository.git('log', '--topo-order', '--format=%s')
    }

    function read(path: string): string {
        return readFileSync(join(repository.path, path), 'utf8')
    }

    async function readOperation(): Promise<Operation | null> {
        return (await session.readStatus()).operation
    }

    async function drop(revision: string): Promise<void> {
        await session.dropCommit({
            commitHash: hashOf(revision),
            headHash: hashOf('HEAD'),
            movesOtherBranches: false
        })
    }

    // Runs `git rebase -i`, editing the todo list with a sed script. A rebase that stops can fail.
    function rebase(todoScript: string, ...rebaseArguments: string[]): void {
        process.env['GIT_SEQUENCE_EDITOR'] = sedTodoEditor(repository.path, todoScript)
        try {
            repository.git('-c', 'core.editor=true', 'rebase', '-i', ...rebaseArguments)
        } catch {
            // Stopped partway.
        } finally {
            delete process.env['GIT_SEQUENCE_EDITOR']
        }
    }

    async function expectNoSkip(): Promise<void> {
        const headHash = hashOf('HEAD')
        expect(await readOperation()).toMatchObject({ kind: 'rebase', canSkip: false })
        await expect(session.skipOperation()).rejects.toThrow('There is no commit to skip')
        expect(hashOf('HEAD')).toBe(headHash)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // X and "Same line" change line 5 of notes.txt one after the other, so leaving out X conflicts.
    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('staged.txt', 'first\n')
        repository.writeFile('notes.txt', notes('5'))
        repository.git('add', '.')
        repository.git('commit', '-qm', 'First')
        commitFile('notes.txt', notes('x'), 'X')
        commitFile('notes.txt', notes('same line'), 'Same line')
        commitFile('other.txt', 'other\n', 'Other')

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

    it('finishes a Drop, keeps staged and untracked files, and can be undone', async () => {
        const headHash = hashOf('HEAD')
        repository.writeFile('staged.txt', 'staged\n')
        repository.git('add', 'staged.txt')
        repository.writeFile('untracked.txt', 'untracked\n')
        const changes = repository.git('status', '--porcelain')
        await drop('HEAD~2')
        repository.writeFile('notes.txt', notes('half resolved'))

        const result = await session.skipOperation()

        expect(result).toMatchObject({ record: { exitCode: 0 }, hasStashConflict: false })
        expect(result.record.typedCommand).toContain('git rebase --skip')
        expect(subjects()).toBe('Other\nFirst\n')
        expect(repository.git('status', '--porcelain')).toBe(changes)
        expect(await session.undo('undo')).toMatchObject({
            kind: 'done',
            label: expect.stringMatching(/^drop /)
        })
        expect(hashOf('HEAD')).toBe(headHash)
        expect(repository.git('status', '--porcelain')).toBe(changes)
    })

    it('puts uncommitted changes back after skipping two stops, the second one resolved', async () => {
        commitFile('notes.txt', notes('third'), 'Third')
        repository.writeFile('staged.txt', 'staged\n')
        repository.git('add', 'staged.txt')
        repository.writeFile('other.txt', 'unstaged\n')
        const changes = repository.git('status', '--porcelain')
        await drop('HEAD~3')
        await session.skipOperation()
        repository.writeFile('notes.txt', notes('resolved'))
        repository.git('add', 'notes.txt')

        await session.skipOperation()

        expect(subjects()).toBe('Other\nFirst\n')
        expect(repository.git('status', '--porcelain')).toBe(changes)
    })

    it.each(['pick', 'reword', 'edit'])('leaves out a conflicting %s line', async (command) => {
        rebase(`1s/^pick/drop/;2s/^pick/${command}/`, 'HEAD~3')
        expect(await readOperation()).toMatchObject({ canSkip: true, stoppedAt: { summary: 'Same line' } })

        await session.skipOperation()

        expect(await readOperation()).toBeNull()
        expect(subjects()).toBe('Other\nFirst\n')
    })

    it.each(['fixup', 'squash'])('keeps the commit a conflicting %s was going into', async (command) => {
        commitFile('notes.txt', notes('a'), 'A')
        commitFile('notes.txt', notes('middle'), 'Middle')
        commitFile('notes.txt', notes('last'), 'Last')
        rebase(`3s/^pick/${command}/;2d`, 'HEAD~3')
        expect(await readOperation()).toMatchObject({ canSkip: true })

        await session.skipOperation()

        expect(await readOperation()).toBeNull()
        expect(subjects()).toBe('A\nOther\nSame line\nX\nFirst\n')
        expect(read('notes.txt')).toBe(notes('a'))
    })

    it('leaves out a merge, with everything the merged branch brought', async () => {
        commitFile('other.txt', 'x\n', 'Base')
        repository.git('switch', '-q', '-c', 'side')
        commitFile('notes.txt', notes('same line').replace('1\n', 'side\n'), 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', notes('same line').replace('1\n', 'main\n'), 'Main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('notes.txt', notes('same line').replace('1\n', 'resolved\n'))
        repository.git('commit', '-qam', 'Merge side')
        commitFile('other.txt', 'later\n', 'Later')
        await drop('HEAD~3')
        expect(await readOperation()).toMatchObject({ canSkip: true, mergedName: 'side' })

        await session.skipOperation()

        // "Later" changes the line the dropped commit wrote, so the rebase stops there next.
        expect(await readOperation()).toMatchObject({ stoppedAt: { summary: 'Later' } })
        await session.skipOperation()
        expect(subjects()).toBe('Main\nOther\nSame line\nX\nFirst\n')
        expect(read('notes.txt')).not.toContain('side')
    })

    it('names the merged branch and leaves out the merge when rebasing onto another branch', async () => {
        repository.git('branch', 'base')
        repository.git('switch', '-q', '-c', 'side')
        commitFile('notes.txt', notes('side'), 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', notes('main'), 'Main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('notes.txt', notes('resolved'))
        repository.git('commit', '-qam', 'Merge side')
        repository.git('switch', '-q', '-c', 'onto', 'base')
        commitFile('new.txt', 'new\n', 'New base')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git('rebase', '--rebase-merges', 'onto')).toThrow()
        const operation = await readOperation()
        expect(operation).toMatchObject({ canSkip: true, mergedName: 'side' })
        expect(operation?.inPlace).toBeUndefined()

        await session.skipOperation()

        expect(await readOperation()).toBeNull()
        expect(subjects()).toBe('Main\nNew base\nOther\nSame line\nX\nFirst\n')
        expect(read('notes.txt')).toBe(notes('main'))
    })

    it('leaves out a commit of a rebase onto another branch', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~2')
        commitFile('notes.txt', notes('side'), 'Side')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git('rebase', 'side')).toThrow()
        expect(await readOperation()).toMatchObject({ canSkip: true })

        await session.skipOperation()

        expect(subjects()).toBe('Other\nSide\nX\nFirst\n')
    })

    it('goes on to the next conflict', async () => {
        commitFile('notes.txt', notes('third'), 'Third')
        await drop('HEAD~3')

        const result = await session.skipOperation()

        expect(result.hasNewConflicts).toBe(true)
        expect(await readOperation()).toMatchObject({ canSkip: true, stoppedAt: { summary: 'Third' } })
    })

    it('reports a skip that git refuses because the index is locked', async () => {
        await drop('HEAD~2')
        repository.writeFile('.git/index.lock', '')

        const result = await session.skipOperation()

        expect(result.record.exitCode).not.toBe(0)
        expect(result.hasNewConflicts).toBe(false)
    })

    it('says so when stashed changes conflict after the skip', async () => {
        repository.writeFile('notes.txt', notes('uncommitted'))
        await drop('HEAD~2')

        const result = await session.skipOperation()

        expect(result.hasStashConflict).toBe(true)
        expect(repository.git('stash', 'show', '-p')).toContain('+uncommitted')
    })

    it('has no commit to skip at an edit line that applied cleanly', async () => {
        rebase('1s/^pick/edit/', 'HEAD~2')
        await expectNoSkip()
    })

    it('has no commit to skip when a commit-msg hook refuses a reword', async () => {
        repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\nexit 1\n')
        rebase('1s/^pick/reword/', 'HEAD~2')
        await expectNoSkip()
    })

    it('has no commit to skip once a resolved conflict is committed by hand', async () => {
        await drop('HEAD~2')
        repository.writeFile('notes.txt', notes('resolved'))
        repository.git('commit', '-qam', 'By hand')
        await expectNoSkip()
    })

    it.each(['break', 'exec false'])('has no commit to skip at a %s line', async (line) => {
        rebase(`1a ${line}`, 'HEAD~2')
        await expectNoSkip()
    })

    it('has no commit to skip when an untracked file is in the way', async () => {
        rebase('1i break', 'HEAD~1')
        repository.writeFile('other.txt', 'untracked\n')
        expect(() => repository.git('rebase', '--continue')).toThrow()
        await expectNoSkip()
    })

    it.each(['merge', 'cherry-pick'])('has no commit to skip in a %s', async (command) => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~2')
        commitFile('notes.txt', notes('side'), 'Side')
        repository.git('switch', '-q', 'main')
        expect(() => repository.git(command, 'side')).toThrow()

        expect(await readOperation()).toMatchObject({ kind: command, canSkip: false })
        await expect(session.skipOperation()).rejects.toThrow('There is no commit to skip')
    })
})
