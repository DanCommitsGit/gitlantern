import type { CommandRecord } from '../shared/command-record'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import type { GitConfigChange, GitConfigOperation, GitConfigTarget } from '../shared/git-config'

describe('git config in a repository session', () => {
    let repository: TestRepository
    let session: RepositorySession
    let globalConfigPath: string
    let previousGlobalConfig: string | undefined

    function change(
        name: string,
        operation: GitConfigOperation,
        target: GitConfigTarget = { kind: 'local' }
    ): Promise<CommandRecord> {
        const request: GitConfigChange = { target, name, operation }
        return session.changeGitConfig(request)
    }

    function localValues(name: string): string[] {
        try {
            return repository.git('config', '--local', '--get-all', '--', name).trim().split('\n')
        } catch {
            return []
        }
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
        previousGlobalConfig = process.env['GIT_CONFIG_GLOBAL']
        globalConfigPath = join(repository.path, '.git', 'test-global-config').replaceAll('\\', '/')
        repository.writeFile('.git/test-global-config', '[user]\n\tname = Global Name\n')
        process.env['GIT_CONFIG_GLOBAL'] = globalConfigPath

        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        process.env['GIT_CONFIG_GLOBAL'] = previousGlobalConfig
        repository.remove()
    })

    it('reads the global and local settings with the files they are in', async () => {
        repository.git('config', 'user.email', 'local@example.com')

        const snapshot = await session.readGitConfig()

        expect(snapshot.hasRepository).toBe(true)
        expect(snapshot.isWorktreeConfigEnabled).toBe(false)
        expect(snapshot.files.global).toBe(globalConfigPath)
        expect(snapshot.files.local).toMatch(/\.git\/config$/)
        expect(snapshot.entries.find(({ name }) => name === 'user.name')).toMatchObject({
            scope: 'global',
            file: globalConfigPath,
            value: 'Global Name'
        })
        expect(snapshot.entries.find(({ name }) => name === 'user.email')).toMatchObject({
            scope: 'local',
            value: 'local@example.com'
        })
    })

    it('puts a setting back into an include file that has no settings left', async () => {
        repository.writeFile('included.config', '[user]\n\temail = included@example.com\n')
        repository.git('config', 'include.path', '../included.config')
        const included = (await session.readGitConfig()).entries.find(({ name }) => name === 'user.email')
        const target: GitConfigTarget = { kind: 'file', path: included!.file! }

        await change('user.email', { kind: 'unset' }, target)
        await session.readGitConfig()
        const record = await change('user.email', { kind: 'set', value: 'back@example.com' }, target)

        expect(record.exitCode).toBe(0)
    })

    it("gives the repository's own settings as that file's, with its full path", async () => {
        repository.git('config', 'user.email', 'local@example.com')

        const { entries, files } = await session.readGitConfig()

        expect(entries.find(({ name }) => name === 'user.email')).toMatchObject({
            isIncluded: false,
            file: files.local
        })
    })

    it('gives a relative include file a full path that can be changed', async () => {
        repository.writeFile('.git/extra.config', '[user]\n\temail = extra@example.com\n')
        repository.git('config', 'include.path', 'extra.config')
        const { entries, files } = await session.readGitConfig()
        const included = entries.find(({ name }) => name === 'user.email')
        expect(included).toMatchObject({
            isIncluded: true,
            file: files.local!.replace(/config$/, 'extra.config')
        })

        await change(
            'user.email',
            { kind: 'set', value: 'new@example.com' },
            {
                kind: 'file',
                path: included!.file!
            }
        )

        expect(repository.git('config', 'user.email').trim()).toBe('new@example.com')
    })

    it('gives an include file reached through ".." its direct path', async () => {
        repository.writeFile('included.config', '[user]\n\temail = included@example.com\n')
        repository.git('config', 'include.path', '../included.config')

        const { entries, files } = await session.readGitConfig()

        expect(entries.find(({ name }) => name === 'user.email')).toMatchObject({
            isIncluded: true,
            file: files.local!.replace(/\.git\/config$/, 'included.config')
        })
    })

    it("gives the shared settings of a linked worktree as the local file's", async () => {
        repository.git('config', 'user.email', 'local@example.com')
        repository.git('commit', '--allow-empty', '-m', 'first')
        repository.git('worktree', 'add', '-q', '.git/linked')
        await session.open(join(repository.path, '.git', 'linked'))

        const { entries, files } = await session.readGitConfig()

        expect(entries.find(({ name }) => name === 'user.email')).toMatchObject({
            isIncluded: false,
            file: files.local
        })
    })

    it('knows when settings are kept for each worktree', async () => {
        repository.git('config', 'extensions.worktreeConfig', 'true')

        expect((await session.readGitConfig()).isWorktreeConfigEnabled).toBe(true)
    })

    it('sets a key, replaces it, and unsets it', async () => {
        expect(await change('user.name', { kind: 'set', value: 'Ann' })).toMatchObject({
            exitCode: 0,
            typedCommand: 'git config --local user.name Ann'
        })
        expect(localValues('user.name')).toEqual(['Ann'])

        await change('user.name', { kind: 'set', value: 'Bob' })
        expect(localValues('user.name')).toEqual(['Bob'])

        await change('user.name', { kind: 'unset' })
        expect(localValues('user.name')).toEqual([])
    })

    it('adds values, changes one of them, and removes one of them', async () => {
        await change('remote.origin.fetch', { kind: 'set', value: '+refs/heads/*:refs/remotes/origin/*' })
        await change('remote.origin.fetch', { kind: 'add', value: '+refs/tags/*:refs/tags/*' })
        await change('remote.origin.fetch', { kind: 'add', value: '+refs/notes/*:refs/notes/*' })
        expect(localValues('remote.origin.fetch')).toHaveLength(3)

        await change('remote.origin.fetch', {
            kind: 'replace',
            previousValue: '+refs/tags/*:refs/tags/*',
            value: '+refs/pull/*:refs/pull/*'
        })
        expect(localValues('remote.origin.fetch')).toEqual([
            '+refs/heads/*:refs/remotes/origin/*',
            '+refs/pull/*:refs/pull/*',
            '+refs/notes/*:refs/notes/*'
        ])

        await change('remote.origin.fetch', { kind: 'remove-value', value: '+refs/pull/*:refs/pull/*' })
        expect(localValues('remote.origin.fetch')).toEqual([
            '+refs/heads/*:refs/remotes/origin/*',
            '+refs/notes/*:refs/notes/*'
        ])
    })

    it('treats a value that looks like a pattern as the exact text', async () => {
        await change('safe.directory', { kind: 'add', value: '*' })
        await change('safe.directory', { kind: 'add', value: 'C:/a.b' })

        await change('safe.directory', { kind: 'remove-value', value: '*' })

        expect(localValues('safe.directory')).toEqual(['C:/a.b'])
    })

    it('reports the git error for a key it refuses', async () => {
        const record = await change('user.nope', { kind: 'unset' })

        expect(record.exitCode).not.toBe(0)
    })

    it('writes to the global file', async () => {
        expect((await session.readGitConfig()).files.global).toBe(globalConfigPath)

        await change('user.name', { kind: 'set', value: 'Changed' }, { kind: 'global' })

        expect(repository.git('config', '--global', 'user.name').trim()).toBe('Changed')
    })

    it('edits an include file that the last read reported, and no other file', async () => {
        repository.writeFile('included.config', '[user]\n\temail = included@example.com\n')
        repository.git('config', 'include.path', '../included.config')
        const { entries } = await session.readGitConfig()
        const includedPath = entries.find(({ name }) => name === 'user.email')?.file
        expect(includedPath).toMatch(/included\.config$/)

        const record = await change(
            'user.email',
            { kind: 'set', value: 'edited@example.com' },
            { kind: 'file', path: includedPath! }
        )

        expect(record.exitCode).toBe(0)
        expect(repository.git('config', 'user.email').trim()).toBe('edited@example.com')
        await expect(
            change('user.email', { kind: 'set', value: 'x' }, { kind: 'file', path: globalConfigPath })
        ).rejects.toThrow("isn't one git reads")
        await expect(
            change(
                'user.email',
                { kind: 'set', value: 'x' },
                { kind: 'file', path: join(repository.path, 'other.config') }
            )
        ).rejects.toThrow("isn't one git reads")
    })

    it('rejects an include file before any read', async () => {
        await expect(
            change('user.email', { kind: 'set', value: 'x' }, { kind: 'file', path: globalConfigPath })
        ).rejects.toThrow("isn't one git reads")
    })

    it('hides a value that holds a secret in the command and in the output', async () => {
        const record = await change('http.extraheader', {
            kind: 'set',
            value: 'Authorization: Bearer secret-token'
        })

        expect(record.exitCode).toBe(0)
        expect(localValues('http.extraheader')).toEqual(['Authorization: Bearer secret-token'])
        for (const text of [record.typedCommand, record.ranCommand, record.exactCommand, record.output]) {
            expect(text).not.toContain('secret-token')
        }
        expect(record.typedCommand).toContain('***')
    })

    it('hides the user name and password in a URL', async () => {
        const record = await change('remote.origin.url', {
            kind: 'set',
            value: 'https://me:token@example.com/r.git'
        })

        expect(record.typedCommand).not.toContain('token')
        expect(record.exactCommand).not.toContain('token')
    })

    it('trusts the programs a change in the local file adds, so the next open asks nothing', async () => {
        await change('core.fsmonitor', { kind: 'set', value: './watch.sh' })

        await expect(session.open(repository.path)).resolves.toMatchObject({ kind: 'opened' })
        const otherSession = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await otherSession.checkGit()
        await expect(otherSession.open(repository.path)).resolves.toMatchObject({ kind: 'needs-trust' })
    })

    it('does not trust a program that was already in the local file when another setting is saved', async () => {
        repository.git('config', '--local', 'core.fsmonitor', './added-by-another-tool.sh')

        await change('user.name', { kind: 'set', value: 'Ann' })

        await expect(session.open(repository.path)).resolves.toMatchObject({ kind: 'needs-trust' })
    })

    it('does not ask about a program set in the global file', async () => {
        await change('core.fsmonitor', { kind: 'set', value: './watch.sh' }, { kind: 'global' })

        await expect(session.open(repository.path)).resolves.toMatchObject({ kind: 'opened' })
    })

    it('has no local file to change without a repository', async () => {
        const closedSession = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await closedSession.checkGit()

        const snapshot = await closedSession.readGitConfig()

        expect(snapshot.hasRepository).toBe(false)
        expect(snapshot.files.local).toBeNull()
        expect(snapshot.entries.some(({ scope }) => scope === 'local')).toBe(false)
        await expect(
            closedSession.changeGitConfig({
                target: { kind: 'local' },
                name: 'user.name',
                operation: { kind: 'set', value: 'x' }
            })
        ).rejects.toThrow('No repository is open')
    })
})
