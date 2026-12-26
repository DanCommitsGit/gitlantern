import { existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { includedGit } from '../git/included-git'
import type { GitRepository } from '../git/run-git'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    testGitPath,
    type TestRepository
} from '../git/test-repository'
import { createSuggestionSource } from './suggestion-source'

const docsPath = resolve(import.meta.dirname, '../../../resources/git-command-docs.json')
const longBranch = `feature/${'very-long-branch-name-'.repeat(8)}end`

let folder: TestRepository
let remote: ReturnType<typeof createBareRemote>
let repository: GitRepository
const source = createSuggestionSource(docsPath)

beforeAll(async () => {
    isolateGitEnvironment()
    repository = { ...(await includedGit(null)), repositoryPath: '' }
    folder = createTestRepository()
    repository.repositoryPath = folder.path
    remote = createBareRemote()
    folder.writeFile('a.txt', 'a\n')
    folder.git('add', 'a.txt')
    folder.git('commit', '-q', '-m', 'first')
    folder.git('remote', 'add', 'origin', remote.path)
    folder.git('push', '-q', 'origin', 'main')
    folder.git('tag', 'v1')
    // In a deep temporary folder, longBranch's ref path exceeds the Windows limit.
    folder.git('config', 'core.longpaths', 'true')
    folder.git('branch', longBranch)
    folder.git('branch', 'fix/café')
    folder.writeFile('a.txt', 'stashed\n')
    folder.git('stash', 'push', '-q', '-m', 'Half done')
    folder.writeFile('café notes.txt', 'new\n')
    folder.writeFile('a.txt', 'changed\n')
    folder.git('config', 'alias.trace', '!echo ran > trace.txt')
    folder.git('config', 'alias.whatchanged', '!echo ran > trace.txt')
    folder.git('config', 'alias.get', 'fetch https://name:secret@example.com/repository.git')
})

afterAll(() => {
    folder.remove()
    remote.remove()
})

async function flagNames(command: string, subcommand?: string): Promise<string[]> {
    const { flags } = await source.readFlags(repository, command, subcommand)
    return flags.map((flag) => flag.name)
}

describe('readCommands', () => {
    it('lists commands with their summaries, and aliases with what they run', async () => {
        const commands = await source.readCommands(repository)
        const named = (name: string): unknown => commands.find((command) => command.name === name)

        expect(named('push')).toEqual({
            name: 'push',
            description: 'Update remote refs along with associated objects',
            isAlias: false
        })
        expect(named('get')).toEqual({
            name: 'get',
            description: 'fetch https://***@example.com/repository.git',
            isAlias: true
        })
        expect(named('trace')).toMatchObject({ isAlias: true })
    })
})

describe('readFlags', () => {
    it("lists git's flags with the documented descriptions", async () => {
        const { flags } = await source.readFlags(repository, 'push')
        const force = flags.find((flag) => flag.name === '--force')

        expect(force?.sameAs).toEqual(['-f'])
        expect(force?.description).toBeTruthy()
        expect(flags.map((flag) => flag.name)).toContain('--force-with-lease')
    })

    it('adds documented flags that git leaves out of its list', async () => {
        expect(await flagNames('log')).toEqual(expect.arrayContaining(['--decorate', '--oneline', '--graph']))
    })

    it('lists subcommands and the flags of one', async () => {
        const { subcommands } = await source.readFlags(repository, 'stash')

        expect(subcommands).toEqual(expect.arrayContaining(['push', 'pop', 'apply']))
        expect(await flagNames('stash', 'push')).toContain('--include-untracked')
        expect(await flagNames('stash', 'push')).not.toContain('--index')
    })

    it('adds no documented flags to a subcommand, or a command with subcommands, that git answers for', async () => {
        expect(await flagNames('stash', 'clear')).toEqual([])
        expect(await flagNames('remote')).not.toContain('--tags')
        expect(await flagNames('remote', 'add')).toContain('--tags')
    })

    it('adds documented short flags that have no long spelling', async () => {
        expect(await flagNames('clean')).toContain('-x')
    })

    it('uses the documentation for a command without the completion helper', async () => {
        expect(await flagNames('submodule')).toContain('--recursive')
        expect(await flagNames('rev-parse')).not.toContain('--git-completion-helper-all')
        expect(await flagNames('nonsense')).toEqual([])
    })

    it('never runs an alias', async () => {
        for (const alias of ['trace', 'TRACE', 'whatchanged']) {
            expect(await source.readFlags(repository, alias)).toEqual({ subcommands: [], flags: [] })
        }
        expect(existsSync(join(folder.path, 'trace.txt'))).toBe(false)
    })

    it.each(['included', 'installed'])('changes nothing in the repository with the %s git', async (which) => {
        const asked =
            which === 'included' ? repository : { gitPath: testGitPath(), repositoryPath: folder.path }
        const snapshot = (): string[] => [
            folder.git('count-objects', '-v'),
            folder.git('for-each-ref'),
            folder.git('status', '--porcelain', '--ignored'),
            folder.git('stash', 'list'),
            folder.git('config', '--list', '--local'),
            folder.git('worktree', 'list')
        ]
        const before = snapshot()
        const freshSource = createSuggestionSource(docsPath)

        for (const command of [
            'bisect',
            'notes',
            'reflog',
            'remote',
            'sparse-checkout',
            'stash',
            'worktree'
        ]) {
            const { subcommands } = await freshSource.readFlags(asked, command)
            await Promise.all(
                [...subcommands, 'start', 'run', 'reset', 'create'].map((subcommand) =>
                    freshSource.readFlags(asked, command, subcommand)
                )
            )
        }
        for (const command of ['add', 'branch', 'checkout', 'clean', 'commit', 'gc', 'reset', 'tag', 'gui']) {
            await freshSource.readFlags(asked, command)
        }

        expect(snapshot()).toEqual(before)
        expect(existsSync(join(folder.path, '.git', 'BISECT_START'))).toBe(false)
    })
})

describe('readNames', () => {
    it('reads branches, tags, remotes, stashes and changed files', async () => {
        const names = await source.readNames(repository)

        expect(names.branches).toEqual(expect.arrayContaining(['main', longBranch, 'fix/café']))
        expect(names.remoteBranches).toEqual(['origin/main'])
        expect(names.tags).toEqual(['v1'])
        expect(names.remotes).toEqual(['origin'])
        expect(names.stashes).toEqual([{ name: 'stash@{0}', message: 'Half done' }])
        expect(names.unstaged.map((change) => change.path)).toEqual(['a.txt', 'café notes.txt'])
        expect(names.staged).toEqual([])
    })

    it('reads 2,000 branches, without the HEAD of a remote', async () => {
        const large = createTestRepository()
        try {
            large.writeFile('a.txt', 'a\n')
            large.git('add', 'a.txt')
            large.git('commit', '-q', '-m', 'first')
            const hash = large.git('rev-parse', 'HEAD').trim()
            const packedRefs = Array.from({ length: 2000 }, (_, i) => `${hash} refs/heads/branch-${i}\n`)
            packedRefs.push(`${hash} refs/remotes/origin/main\n`)
            large.writeFile('.git/packed-refs', packedRefs.join(''))
            large.git('symbolic-ref', 'refs/remotes/origin/HEAD', 'refs/remotes/origin/main')

            const names = await source.readNames({ ...repository, repositoryPath: large.path })

            expect(names.branches).toHaveLength(2001)
            expect(names.remoteBranches).toEqual(['origin/main'])
        } finally {
            large.remove()
        }
    })

    it('gives empty lists when git fails', async () => {
        const missing = { ...repository, repositoryPath: join(folder.path, 'missing') }

        expect(await source.readNames(missing)).toEqual({
            branches: [],
            remoteBranches: [],
            tags: [],
            remotes: [],
            stashes: [],
            unstaged: [],
            staged: []
        })
        expect(await source.readCommands(missing)).toEqual([])
        expect(await source.readFlags(missing, 'push')).toEqual({ subcommands: [], flags: [] })
    })
})
