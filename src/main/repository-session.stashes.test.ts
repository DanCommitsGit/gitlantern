import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { StashRequest } from '../shared/stash-plan'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import type { SettingsStore } from './settings'
import { createMemorySettingsStore } from './test-settings-store'

describe('stashes in a repository session', () => {
    let repository: TestRepository
    let session: RepositorySession

    function stashNew(fileContents: string, message: string): void {
        repository.writeFile('notes.txt', fileContents)
        repository.git('stash', 'push', '-q', '-m', message)
    }

    function stashMessages(): string[] {
        return repository.git('stash', 'list', '--format=%gs').trim().split('\n').filter(Boolean)
    }

    let settings: SettingsStore

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'one\n')
        repository.git('add', '.')
        repository.git('commit', '-q', '-m', 'First')
        settings = createMemorySettingsStore({ gitSource: 'installed' })
        session = new RepositorySession(createMemoryAppDataStore(), settings)
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        repository.remove()
    })

    it('stashes the changes with the message it was given', async () => {
        repository.writeFile('notes.txt', 'two\n')

        const [record] = await session.pushStash(stashRequest('Try this', ['notes.txt']))

        expect(record.typedCommand).toBe('git stash push -m "Try this"')
        expect(record.exitCode).toBe(0)
        expect(stashMessages()).toEqual(['On main: Try this'])
        expect(repository.git('status', '--porcelain').trim()).toBe('')
    })

    it('leaves the message to git when it is empty', async () => {
        repository.writeFile('notes.txt', 'two\n')

        const [record] = await session.pushStash(stashRequest('', ['notes.txt']))

        expect(record.typedCommand).toBe('git stash push')
        expect(stashMessages()).toEqual([expect.stringMatching(/^WIP on main: [0-9a-f]+ First$/)])
    })

    it('stashes untracked files only when asked to', async () => {
        repository.writeFile('added.txt', 'new\n')
        repository.writeFile('notes.txt', 'two\n')

        await session.pushStash(stashRequest('Tracked only', ['notes.txt']))
        expect(repository.git('status', '--porcelain').trim()).toBe('?? added.txt')

        repository.writeFile('notes.txt', 'three\n')
        await session.pushStash(stashRequest('Everything', ['notes.txt', 'added.txt']))
        expect(repository.git('status', '--porcelain').trim()).toBe('')
    })

    const stashRequest = (message: string, files: string[]): StashRequest => ({
        message,
        files,
        keepStaged: false
    })

    it('stages again what was staged when the setting or git asks for it', async () => {
        async function popStaged(): Promise<string> {
            repository.writeFile('notes.txt', 'staged\n')
            repository.git('add', 'notes.txt')
            repository.git('stash', 'push', '-q')
            const [newest] = await session.readStashes()
            await session.popStash(newest)
            const status = repository.git('status', '--porcelain').trimEnd()
            repository.git('reset', '-q', '--hard')
            return status
        }

        expect(await popStaged()).toBe(' M notes.txt')

        settings.set('restageStashedChanges', true)
        expect(await popStaged()).toBe('M  notes.txt')

        settings.set('restageStashedChanges', false)
        repository.git('config', 'stash.index', 'true')
        expect(await popStaged()).toBe('M  notes.txt')

        repository.writeFile('notes.txt', 'listed\n')
        repository.git('stash', 'push', '-q')
        expect(await session.readStashes()).toMatchObject([{ gitRestages: true }])
    })

    it('says how to get past a restage that conflicts, and keeps the stash', async () => {
        settings.set('restageStashedChanges', true)
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.git('stash', 'push', '-q')
        repository.writeFile('notes.txt', 'committed since\n')
        repository.git('commit', '-q', '-a', '-m', 'Second')
        const [newest] = await session.readStashes()

        const record = await session.popStash(newest)

        expect(record.exitCode).not.toBe(0)
        expect(record.output).toContain('turn off "Pop and Apply restage what was staged"')
        expect(await session.readStashes()).toHaveLength(1)
    })

    it('restores one file from a stash, and Undo puts the old copy back', async () => {
        repository.writeFile('gone.txt', 'gone\n')
        repository.git('add', 'gone.txt')
        repository.git('commit', '-q', '-m', 'Second')
        repository.writeFile('notes.txt', 'stashed\n')
        repository.git('rm', '-q', 'gone.txt')
        repository.writeFile('new.txt', 'untracked\n')
        repository.git('stash', 'push', '-q', '--include-untracked')
        repository.writeFile('notes.txt', 'edited since\n')
        const [stash] = await session.readStashes()
        const { files } = await session.readStashFiles(stash.hash)

        for (const file of files) {
            expect((await session.restoreFromStash(stash, file)).exitCode).toBe(0)
        }

        const read = (path: string): string => readFileSync(join(repository.path, path), 'utf8').trim()
        expect([read('notes.txt'), read('new.txt')]).toEqual(['stashed', 'untracked'])
        expect(existsSync(join(repository.path, 'gone.txt'))).toBe(false)
        expect(await session.readStashes()).toHaveLength(1)

        await session.undo('undo')
        await session.undo('undo')
        await session.undo('undo')

        expect([read('notes.txt'), read('gone.txt')]).toEqual(['edited since', 'gone'])
        expect(existsSync(join(repository.path, 'new.txt'))).toBe(false)
    })

    it('drops every stash, and Undo brings them all back', async () => {
        for (const contents of ['two\n', 'three\n']) {
            repository.writeFile('notes.txt', contents)
            repository.git('stash', 'push', '-q', '-m', contents.trim())
        }

        const record = await session.dropAllStashes()

        expect(record.typedCommand).toBe('git stash clear')
        expect(await session.readStashes()).toHaveLength(0)

        await session.undo('undo')

        expect(stashMessages()).toEqual(['On main: three', 'On main: two'])
    })

    it('applies a stash and keeps it', async () => {
        stashNew('two\n', 'older')
        stashNew('three\n', 'newer')
        const [, older] = await session.readStashes()

        const record = await session.applyStash(older)

        expect(record.typedCommand).toBe('git stash apply "stash@{1}"')
        expect(record.exitCode).toBe(0)
        expect(repository.git('status', '--porcelain').trim()).toBe('M notes.txt')
        expect(stashMessages()).toHaveLength(2)
    })

    it('pops the stash that was picked, not the newest one', async () => {
        stashNew('two\n', 'older')
        stashNew('three\n', 'newer')
        const [, older] = await session.readStashes()

        const record = await session.popStash(older)

        expect(record.typedCommand).toBe('git stash pop "stash@{1}"')
        expect(record.exitCode).toBe(0)
        expect(stashMessages()).toEqual(['On main: newer'])
    })

    it('puts a dropped stash back in the list', async () => {
        stashNew('two\n', 'Half done')
        const [stash] = await session.readStashes()
        await session.dropStash(stash)
        const { stashes } = await session.readOldStashes()
        expect(stashes.map((commit) => commit.hash)).toEqual([stash.hash])

        const record = await session.restoreOldStash(stash.hash)

        expect(record.exitCode).toBe(0)
        expect(stashMessages()).toEqual(['On main: Half done'])
        expect((await session.readOldStashes()).stashes).toEqual([])
    })

    it('refuses to put back a commit that is not an old stash', async () => {
        const head = repository.git('rev-parse', 'HEAD').trim()

        await expect(session.restoreOldStash(head)).rejects.toThrow('The stashes changed')
    })

    it('keeps the stash when popping it stops on a conflict', async () => {
        stashNew('two\n', 'conflicting')
        repository.writeFile('notes.txt', 'other\n')
        repository.git('commit', '-q', '-am', 'Second')
        const [stash] = await session.readStashes()

        const record = await session.popStash(stash)

        expect(record.exitCode).not.toBe(0)
        expect(record.output).toContain('CONFLICT')
        expect(stashMessages()).toEqual(['On main: conflicting'])
    })

    it('drops one stash and leaves the others', async () => {
        stashNew('two\n', 'older')
        stashNew('three\n', 'newer')
        const [newer] = await session.readStashes()

        const record = await session.dropStash(newer)

        expect(record.exitCode).toBe(0)
        expect(stashMessages()).toEqual(['On main: older'])
    })

    it('refuses to drop a stash that moved since the list was read', async () => {
        stashNew('two\n', 'listed')
        const [listed] = await session.readStashes()
        stashNew('three\n', 'pushed meanwhile')

        await expect(session.dropStash(listed)).rejects.toThrow('The stashes changed')
        expect(stashMessages()).toEqual(['On main: pushed meanwhile', 'On main: listed'])
    })

    it('refuses a stash that is gone', async () => {
        stashNew('two\n', 'listed')
        const [listed] = await session.readStashes()
        repository.git('stash', 'drop', '-q')

        await expect(session.popStash(listed)).rejects.toThrow('The stashes changed')
    })

    it('creates a branch from a stash, applies it there and drops it', async () => {
        stashNew('two\n', 'to branch')
        const [stash] = await session.readStashes()

        const record = await session.branchFromStash(stash, 'from-stash')

        expect(record.typedCommand).toBe('git stash branch from-stash "stash@{0}"')
        expect(record.exitCode).toBe(0)
        expect(repository.git('branch', '--show-current').trim()).toBe('from-stash')
        expect(repository.git('status', '--porcelain').trim()).toBe('M notes.txt')
        expect(stashMessages()).toEqual([])
    })

    it('checks branch names with git', async () => {
        expect(await session.isValidBranchName('feature/one')).toBe(true)
        expect(await session.isValidBranchName('a..b')).toBe(false)
        expect(await session.isValidBranchName('-x')).toBe(false)
        expect(await session.isValidBranchName('')).toBe(false)
    })
})
