import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { GitSource } from '../shared/settings'
import { createMemoryAppDataStore } from './app-data-store'
import {
    commitRequest,
    createTestRepository,
    isolateGitEnvironment,
    type TestRepository
} from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import { sedTodoEditor } from './git/test-todo-editor'

describe('stashing while a file has only its name in the index', () => {
    let repository: TestRepository
    let session: RepositorySession

    async function openSession(gitSource: GitSource = 'installed'): Promise<void> {
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource }),
            undefined,
            async (path) => rmSync(path)
        )
        await session.checkGit()
        await session.open(repository.path)
    }

    const changes = (): string => repository.git('status', '--porcelain', '--untracked-files=all')
    const read = (path: string): string => readFileSync(join(repository.path, path), 'utf8')
    const subjects = (): string => repository.git('log', '--format=%s')

    function commitFile(path: string, contents: string, summary: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--force', path)
        repository.git('commit', '-qm', summary)
    }

    // Stops a rebase to edit a commit that changed a.txt and added new.txt and two.txt, and splits it.
    async function split(): Promise<void> {
        repository.writeFile('a.txt', 'changed\n')
        repository.writeFile('new.txt', 'new\n')
        repository.writeFile('two.txt', 'two\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Both')
        process.env['GIT_SEQUENCE_EDITOR'] = sedTodoEditor(repository.path, '1s/^pick/edit/')
        try {
            repository.git('rebase', '-i', 'HEAD~1')
        } finally {
            delete process.env['GIT_SEQUENCE_EDITOR']
        }
        await session.splitCommit()
        expect(changes()).toBe(' M a.txt\n A new.txt\n A two.txt\n')
    }

    async function stash(files: string[] | 'staged', keepStaged = false): Promise<void> {
        const records = await session.pushStash({ message: 'split', files, keepStaged })
        expect(records.filter((record) => record.exitCode !== 0)).toEqual([])
    }

    async function pop(): Promise<void> {
        const [newest] = await session.readStashes()
        const record = await session.popStash(newest)
        expect(record).toMatchObject({ exitCode: 0 })
    }

    async function commitAndContinue(): Promise<void> {
        // Git refuses to continue while the names are uncommitted.
        expect(() => repository.git('rebase', '--continue')).toThrow()
        repository.git('add', '--all')
        await session.commit(commitRequest('Again', ''))
        await session.continueOperation('', '')

        expect((await session.readStatus()).operation).toBeNull()
        expect(subjects()).toBe('Again\nFirst\n')
        expect(repository.git('show', 'HEAD:new.txt')).toBe('new\n')
        expect(repository.git('show', 'HEAD:two.txt')).toBe('two\n')
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
        repository.git('config', 'core.autocrlf', 'false')
        repository.writeFile('.gitignore', '*.log\n')
        repository.git('add', '.gitignore')
        commitFile('a.txt', 'a\n', 'First')
        await openSession()
    })

    afterEach(() => {
        repository.remove()
    })

    it.each(['installed', 'included'] as const)(
        'stashes everything and pops it back, with the %s git',
        async (gitSource) => {
            await openSession(gitSource)
            await split()

            await stash(['a.txt', 'new.txt', 'two.txt'])
            expect(changes()).toBe('')
            await pop()

            expect(changes()).toBe(' M a.txt\n A new.txt\n A two.txt\n')
            await commitAndContinue()
        }
    )

    it('stashes one file and leaves the rest', async () => {
        await split()

        await stash(['new.txt'])
        expect(changes()).toBe(' M a.txt\n A two.txt\n')
        await pop()

        expect(changes()).toBe(' M a.txt\n A new.txt\n A two.txt\n')
        await commitAndContinue()
    })

    it('stashes while leaving the staged changes', async () => {
        await split()
        repository.git('add', 'a.txt')

        await stash(['a.txt', 'new.txt', 'two.txt'], true)
        expect(changes()).toBe('M  a.txt\n')
        repository.git('commit', '-qm', 'Change a')
        await pop()

        expect(read('new.txt')).toBe('new\n')
        repository.git('add', '--all')
        await session.commit(commitRequest('Again', ''))
        await session.continueOperation('', '')
        expect(subjects()).toBe('Again\nChange a\nFirst\n')
    })

    it('stashes staged changes and keeps the names', async () => {
        await split()
        repository.git('add', 'a.txt')

        await stash('staged')
        expect(changes()).toBe(' A new.txt\n A two.txt\n')
        await pop()

        await commitAndContinue()
    })

    // Undo is refused while a rebase is stopped, so this is outside one.
    it('can undo and redo a stash of the names', async () => {
        repository.writeFile('a.txt', 'changed\n')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', 'new.txt')
        const before = changes()
        await stash(['a.txt', 'new.txt'])

        expect(await session.undo('undo')).toMatchObject({ kind: 'done' })
        expect(changes()).toBe(before)
        expect(read('new.txt')).toBe('new\n')

        expect(await session.undo('redo')).toMatchObject({ kind: 'done' })
        expect(changes()).toBe('')
        expect(await session.readStashes()).toHaveLength(1)
    })

    it('stashes a name .gitignore matches', async () => {
        repository.writeFile('i.log', 'ignored\n')
        repository.git('add', '--intent-to-add', '--force', 'i.log')

        await stash(['i.log'])

        expect(changes()).toBe('')
        await pop()
        expect(read('i.log')).toBe('ignored\n')
    })

    it('applies a stash and makes a branch from one', async () => {
        repository.writeFile('a.txt', 'stashed\n')
        repository.git('stash', 'push', '-q')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', 'new.txt')
        const [newest] = await session.readStashes()

        expect(await session.applyStash(newest)).toMatchObject({ exitCode: 0 })
        expect(changes()).toBe(' M a.txt\n A new.txt\n')
        repository.git('restore', 'a.txt')
        expect(await session.branchFromStash(newest, 'from-stash')).toMatchObject({ exitCode: 0 })
        expect(changes()).toBe(' M a.txt\n A new.txt\n')
    })

    it('keeps the name when a pop stops on a conflict', async () => {
        repository.writeFile('a.txt', 'stashed\n')
        repository.git('stash', 'push', '-q')
        commitFile('a.txt', 'committed\n', 'Change a')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', 'new.txt')
        const [newest] = await session.readStashes()

        expect((await session.popStash(newest)).exitCode).not.toBe(0)

        expect(changes()).toBe('UU a.txt\n A new.txt\n')
    })

    it('stashes, switches and keeps the name', async () => {
        repository.git('switch', '-qc', 'other')
        commitFile('a.txt', 'other\n', 'Change a')
        repository.git('switch', '-q', 'main')
        repository.writeFile('a.txt', 'mine\n')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', 'new.txt')

        const records = await session.stashAndSwitch({ name: 'other', isRemote: false, isCommit: false }, [
            'a.txt'
        ])

        expect(records.filter((record) => record.exitCode !== 0)).toEqual([])
        expect(changes()).toBe(' A new.txt\n')
    })

    it('stashes and rebases, and continues past a conflict', async () => {
        repository.git('switch', '-qc', 'other')
        commitFile('a.txt', 'other\n', 'Change a on other')
        repository.git('switch', '-q', 'main')
        commitFile('a.txt', 'main\n', 'Change a on main')
        repository.writeFile('a.txt', 'mine\n')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', 'new.txt')

        const { result } = await session.stashAndJoinBranch({ join: 'rebase', branchName: 'other' }, [
            'a.txt'
        ])
        expect(result).toMatchObject({ isStopped: true })
        repository.writeFile('a.txt', 'both\n')
        repository.git('add', 'a.txt')
        const { record } = await session.continueOperation('Change a on main', '')

        expect(record).toMatchObject({ exitCode: 0 })
        expect((await session.readStatus()).operation).toBeNull()
        expect(read('new.txt')).toBe('new\n')
    })

    it('drops a commit whose file has other edits', async () => {
        commitFile('a.txt', 'a\nb\nc\nd\ne\nf\ng\nh\n', 'Long')
        commitFile('a.txt', 'dropped\nb\nc\nd\ne\nf\ng\nh\n', 'Dropped')
        commitFile('b.txt', 'b\n', 'Last')
        repository.writeFile('a.txt', 'dropped\nb\nc\nd\ne\nf\ng\nedited\n')
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', 'new.txt')

        const { record } = await session.dropCommit({
            commitHash: repository.git('rev-parse', 'HEAD~1').trim(),
            headHash: repository.git('rev-parse', 'HEAD').trim(),
            movesOtherBranches: false
        })

        expect(record).toMatchObject({ exitCode: 0 })
        expect(subjects()).toBe('Last\nLong\nFirst\n')
        expect(changes()).toBe(' M a.txt\n A new.txt\n')
        expect(read('a.txt')).toBe('a\nb\nc\nd\ne\nf\ng\nedited\n')
    })

    it('stashes the only hunk of a file that has only its name, and pops it back', async () => {
        await split()
        const change = { path: 'new.txt', status: 'A' as const }
        const diff = await session.readDiff(change, false, false, false)
        if (diff.kind !== 'text') throw new Error('Expected a text diff')

        const record = await session.applyPatch({
            change,
            operation: 'stash',
            hunk: diff.hunks[0]!,
            pickedLineIndexes: null
        })
        expect(record).toMatchObject({ exitCode: 0 })
        await pop()

        expect(read('new.txt')).toBe('new\n')
        await commitAndContinue()
    })
})
