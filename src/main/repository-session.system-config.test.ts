import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AdministratorCommand, AdministratorResult } from './administrator/administrator'
import { createMemoryAppDataStore } from './app-data-store'
import type * as RunGitModule from './git/run-git'
import {
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import type { GitConfigChange, GitConfigTarget } from '../shared/git-config'

// Writes to these files fail the way git fails on a file that only an administrator can change.
const deniedFiles = vi.hoisted(() => new Set<string>())

vi.mock('./git/run-git', async (importOriginal) => {
    const original = await importOriginal<typeof RunGitModule>()
    return {
        ...original,
        runGit: (command: RunGitModule.GitCommand) => {
            const [subcommand, option, file] = command.gitArguments
            return subcommand === 'config' && option === '--file' && deniedFiles.has(file)
                ? Promise.resolve({
                      fullArguments: command.gitArguments,
                      exitCode: 255,
                      stdout: Buffer.alloc(0),
                      stderr: Buffer.from(`error: could not lock config file ${file}: Permission denied`)
                  })
                : original.runGit(command)
        }
    }
})

describe('saving system settings', () => {
    let repository: TestRepository
    let session: RepositorySession
    let systemFile: string
    let prompts: AdministratorCommand[][]
    let answer: (commands: AdministratorCommand[]) => AdministratorResult
    const previousEnvironment = { ...process.env }

    /** Runs the commands without any prompt, stopping at the first failure. */
    function approve(commands: AdministratorCommand[]): AdministratorResult {
        for (const { program, arguments: programArguments } of commands) {
            execFileSync(program, programArguments, { stdio: 'ignore' })
        }
        return { kind: 'ran', exitCode: 0, output: '' }
    }

    function set(name: string, value: string, target: GitConfigTarget = { kind: 'system' }): GitConfigChange {
        return { target, name, operation: { kind: 'set', value } }
    }

    function systemValue(name: string): string {
        return repository.git('config', '--file', systemFile, name).trim()
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
        systemFile = join(repository.path, '.git', 'test-system-config').replaceAll('\\', '/')
        repository.writeFile('.git/test-system-config', '[core]\n\tautocrlf = false\n')
        repository.writeFile('.git/test-global-config', '[user]\n\tname = Global Name\n')
        delete process.env['GIT_CONFIG_NOSYSTEM']
        process.env['GIT_CONFIG_SYSTEM'] = systemFile
        process.env['GIT_CONFIG_GLOBAL'] = join(repository.path, '.git', 'test-global-config')

        deniedFiles.clear()
        prompts = []
        answer = approve
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            undefined,
            undefined,
            undefined,
            async (commands) => {
                prompts.push(commands)
                return answer(commands)
            }
        )
        await session.checkGit()
        await session.open(repository.path)
        // Nothing below may run unless the system file is the temporary one.
        expect((await session.readGitConfig()).files.system).toBe(systemFile)
    })

    afterEach(() => {
        process.env['GIT_CONFIG_SYSTEM'] = previousEnvironment['GIT_CONFIG_SYSTEM']
        if (previousEnvironment['GIT_CONFIG_SYSTEM'] === undefined) delete process.env['GIT_CONFIG_SYSTEM']
        process.env['GIT_CONFIG_NOSYSTEM'] = '1'
        repository.remove()
    })

    it('saves a file git can write without a prompt', async () => {
        const result = await session.saveSystemGitConfig([set('core.editor', 'nano')])

        expect(result.outcome).toBe('saved')
        expect(prompts).toEqual([])
        expect(result.records[0]).toMatchObject({
            typedCommand: 'git config --system core.editor nano',
            differsFromTyped: true
        })
        expect(systemValue('core.editor')).toBe('nano')
    })

    it('writes the system file by its path', async () => {
        const record = await session.changeGitConfig(set('core.editor', 'nano'))

        expect(record.ranCommand).toContain('config --file')
        expect(record.typedCommand).toBe('git config --system core.editor nano')
    })

    it('asks once for several changes', async () => {
        deniedFiles.add(systemFile)

        const result = await session.saveSystemGitConfig([
            set('core.editor', 'nano'),
            set('core.autocrlf', 'input')
        ])

        expect(result.outcome).toBe('saved')
        expect(prompts).toHaveLength(1)
        expect(prompts[0].map(({ program }) => program)).toEqual([testGitPath(), testGitPath()])
        expect(result.records.map(({ typedCommand }) => typedCommand)[0]).toBe(
            `${process.platform === 'win32' ? '' : 'sudo '}git config --system core.editor nano`
        )
        expect(systemValue('core.autocrlf')).toBe('input')
    })

    it.each(['declined', 'unavailable'] as const)('records nothing when the prompt is %s', async (kind) => {
        deniedFiles.add(systemFile)
        answer = () => ({ kind })

        const result = await session.saveSystemGitConfig([set('core.editor', 'nano')])

        expect(result).toEqual({ outcome: kind, records: [] })
        expect(readFileSync(systemFile, 'utf8')).not.toContain('nano')
    })

    it('tells which change failed when the run as administrator stops partway', async () => {
        deniedFiles.add(systemFile)
        answer = (commands) => {
            approve(commands.slice(0, 1))
            return { kind: 'ran', exitCode: 4, output: '' }
        }

        const result = await session.saveSystemGitConfig([
            set('core.editor', 'nano'),
            set('core.autocrlf', 'input')
        ])

        expect(result).toMatchObject({ outcome: 'failed', failedChangeIndex: 1 })
        expect(result.records.map(({ exitCode }) => exitCode)).toEqual([0, 4])
    })

    it('prompts for nothing when git refuses a change', async () => {
        deniedFiles.add(systemFile)

        const result = await session.saveSystemGitConfig([
            set('core.editor', 'nano'),
            { target: { kind: 'system' }, name: 'core.missing', operation: { kind: 'unset' } }
        ])

        expect(result).toMatchObject({ outcome: 'failed', failedChangeIndex: 1, records: [] })
        expect(prompts).toEqual([])
        expect(systemValue('core.autocrlf')).toBe('false')
        expect(readFileSync(systemFile, 'utf8')).not.toContain('nano')
    })

    it('changes a file that the system file includes', async () => {
        repository.writeFile('.git/system-included', '[user]\n\temail = included@example.com\n')
        repository.git('config', '--file', systemFile, 'include.path', 'system-included')
        const snapshot = await session.readGitConfig()
        const path = snapshot.entries.find(({ name }) => name === 'user.email')!.file!

        const result = await session.saveSystemGitConfig([
            set('user.email', 'new@example.com', { kind: 'file', path })
        ])

        expect(result.outcome).toBe('saved')
        expect(readFileSync(path, 'utf8')).toContain('new@example.com')
    })

    it('refuses every file that is not the system file or included by it', async () => {
        repository.writeFile('global-included', '[user]\n\temail = global@example.com\n')
        repository.writeFile('local-included', '[user]\n\tsigningKey = key\n')
        repository.git('config', '--global', 'include.path', join(repository.path, 'global-included'))
        repository.git('config', 'include.path', '../local-included')
        const { entries } = await session.readGitConfig()
        const included = ['user.email', 'user.signingkey'].map((name): GitConfigTarget => ({
            kind: 'file',
            path: entries.find((entry) => entry.name === name)!.file!
        }))

        for (const target of [
            { kind: 'global' } as const,
            { kind: 'local' } as const,
            { kind: 'worktree' } as const,
            ...included
        ]) {
            await expect(session.saveSystemGitConfig([set('core.editor', 'nano', target)])).rejects.toThrow()
        }
        expect(prompts).toEqual([])
    })

    it('creates an empty system file to open', async () => {
        process.env['GIT_CONFIG_SYSTEM'] = `${systemFile}-new`
        await session.checkGit()

        const path = await session.gitConfigFileToOpen('system')

        expect(path).toBe(`${systemFile}-new`)
        expect(existsSync(path)).toBe(true)
    })
})
