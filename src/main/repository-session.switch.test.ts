import { mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    type TestRepository
} from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('switching and creating branches', () => {
    let repository: TestRepository
    let session: RepositorySession

    function currentBranch(): string {
        return repository.git('branch', '--show-current').trim()
    }

    function stashCount(): number {
        return repository
            .git('stash', 'list')
            .split('\n')
            .filter((line) => line !== '').length
    }

    function readFile(path: string): string {
        return readFileSync(join(repository.path, path), 'utf8')
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // "other" changes notes.txt and adds added.txt; main is checked out.
    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('notes.txt', 'main\n')
        repository.git('add', 'notes.txt')
        repository.git('commit', '-qm', 'Add notes')
        repository.git('switch', '-qc', 'other')
        repository.writeFile('notes.txt', 'other\n')
        repository.writeFile('added.txt', 'other\n')
        repository.git('add', '.')
        repository.git('commit', '-qm', 'Change notes')
        repository.git('switch', '-q', 'main')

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

    it('switches to a local branch', async () => {
        const result = await session.switchBranch({ name: 'other', isRemote: false })

        expect(result.record).toMatchObject({ typedCommand: 'git switch other', exitCode: 0 })
        expect(result.overwrittenPaths).toEqual([])
        expect(result.otherWorktree).toBeNull()
        expect(currentBranch()).toBe('other')
    })

    it('names the other worktree that has the branch checked out', async () => {
        const worktreePath = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern-worktree-')))
        try {
            repository.git('worktree', 'add', '-q', worktreePath, 'other')

            const result = await session.switchBranch({ name: 'other', isRemote: false })

            expect(result.record.exitCode).not.toBe(0)
            expect(realpathSync.native(result.otherWorktree ?? '')).toBe(worktreePath)
            expect(currentBranch()).toBe('main')
        } finally {
            repository.git('worktree', 'remove', '--force', worktreePath)
            rmSync(worktreePath, { recursive: true, force: true })
        }
    })

    it('switches to a commit with no branch', async () => {
        const otherHash = repository.git('rev-parse', 'other').trim()

        const result = await session.switchBranch({ name: otherHash, isRemote: false, isCommit: true })

        expect(result.record).toMatchObject({
            typedCommand: `git switch --detach ${otherHash.slice(0, 7)}`,
            exitCode: 0
        })
        expect(currentBranch()).toBe('')
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(otherHash)
    })

    it('names the files a switch to a commit would overwrite', async () => {
        repository.writeFile('notes.txt', 'changed on main\n')

        const result = await session.switchBranch({
            name: repository.git('rev-parse', 'other').trim(),
            isRemote: false,
            isCommit: true
        })

        expect(result.record.exitCode).not.toBe(0)
        expect(result.overwrittenPaths).toEqual(['notes.txt'])
        expect(currentBranch()).toBe('main')
    })

    it('does not treat a branch named like --detach as an option', async () => {
        const result = await session.switchBranch({ name: '--detach', isRemote: false })

        expect(result.record.exitCode).not.toBe(0)
        expect(currentBranch()).toBe('main')
    })

    it('creates a branch at the current commit and switches to it', async () => {
        const record = await session.createBranch('fix/new')

        expect(record).toMatchObject({ typedCommand: 'git switch -c fix/new', exitCode: 0 })
        expect(currentBranch()).toBe('fix/new')
        expect(repository.git('rev-parse', 'fix/new')).toBe(repository.git('rev-parse', 'main'))
    })

    it('creates a branch at another commit and switches to it', async () => {
        const otherHash = repository.git('rev-parse', 'other').trim()

        const record = await session.createBranchAt({
            name: 'from-other',
            commitHash: otherHash,
            switchToBranch: true
        })

        expect(record).toMatchObject({
            typedCommand: `git switch -c from-other ${otherHash.slice(0, 7)}`,
            exitCode: 0
        })
        expect(currentBranch()).toBe('from-other')
        expect(repository.git('rev-parse', 'HEAD').trim()).toBe(otherHash)
    })

    it('creates a branch at another commit and stays on the current branch', async () => {
        const otherHash = repository.git('rev-parse', 'other').trim()

        const record = await session.createBranchAt({
            name: 'from-other',
            commitHash: otherHash,
            switchToBranch: false
        })

        expect(record).toMatchObject({
            typedCommand: `git branch from-other ${otherHash.slice(0, 7)}`,
            exitCode: 0
        })
        expect(currentBranch()).toBe('main')
        expect(repository.git('rev-parse', 'from-other').trim()).toBe(otherHash)
    })

    it('does not make a branch from a name git rejects', async () => {
        const mainHash = repository.git('rev-parse', 'main').trim()

        expect(await session.isValidBranchName('fix/new')).toBe(true)
        expect(await session.isValidBranchName('bad name')).toBe(false)
        expect(await session.isValidBranchName('--detach')).toBe(false)
        await expect(
            session.createBranchAt({ name: 'bad..name', commitHash: mainHash, switchToBranch: false })
        ).rejects.toThrow("isn't a valid branch name")
    })

    it('switches to a remote branch through a new local branch that tracks it, when two remotes have it', async () => {
        const remotes = [createBareRemote(), createBareRemote()]
        try {
            remotes.forEach((remote, index) => {
                repository.git('remote', 'add', `remote${index}`, remote.path)
                repository.git('push', '-q', `remote${index}`, 'other:shared')
                repository.git('fetch', '-q', `remote${index}`)
            })

            const result = await session.switchBranch({ name: 'remote1/shared', isRemote: true })

            expect(result.record).toMatchObject({
                typedCommand: 'git switch --track remote1/shared',
                exitCode: 0
            })
            expect(currentBranch()).toBe('shared')
            expect(repository.git('rev-parse', '--abbrev-ref', 'shared@{upstream}').trim()).toBe(
                'remote1/shared'
            )
        } finally {
            remotes.forEach((remote) => remote.remove())
        }
    })

    it('lists remote branches without the remote HEAD', async () => {
        const remote = createBareRemote()
        try {
            repository.git('remote', 'add', 'origin', remote.path)
            repository.git('push', '-q', 'origin', 'main', 'other')
            repository.git('fetch', '-q', 'origin')
            repository.git('remote', 'set-head', 'origin', 'main')

            const names = (await session.readRemoteBranches()).map((branch) => branch.name)

            expect(names).toEqual(['origin/main', 'origin/other'])
        } finally {
            remote.remove()
        }
    })

    it('names the files a switch would overwrite', async () => {
        repository.writeFile('notes.txt', 'changed on main\n')
        repository.writeFile('added.txt', 'untracked on main\n')

        const result = await session.switchBranch({ name: 'other', isRemote: false })

        expect(result.record.exitCode).not.toBe(0)
        expect(result.overwrittenPaths.toSorted()).toEqual(['added.txt', 'notes.txt'])
        expect(currentBranch()).toBe('main')
    })

    it('names no files when git refuses for another reason', async () => {
        const worktreePath = realpathSync.native(mkdtempSync(join(tmpdir(), 'gitlantern-worktree-')))
        try {
            repository.git('worktree', 'add', '-q', join(worktreePath, 'other'), 'other')
            repository.writeFile('notes.txt', 'changed on main\n')

            const result = await session.switchBranch({ name: 'other', isRemote: false })

            expect(result.record.exitCode).not.toBe(0)
            expect(result.overwrittenPaths).toEqual([])
        } finally {
            repository.git('worktree', 'remove', '--force', join(worktreePath, 'other'))
            rmSync(worktreePath, { recursive: true, force: true })
        }
    })

    it('stashes changed files, then switches', async () => {
        repository.writeFile('notes.txt', 'changed on main\n')

        const records = await session.stashAndSwitch({ name: 'other', isRemote: false }, ['notes.txt'])

        expect(records.map((record) => [record.typedCommand, record.exitCode])).toEqual([
            ['git stash push -m "main: before switching"', 0],
            ['git switch other', 0]
        ])
        expect(currentBranch()).toBe('other')
        expect(stashCount()).toBe(1)
    })

    it('includes untracked files in the stash when one is in the way', async () => {
        repository.writeFile('added.txt', 'untracked on main\n')

        const records = await session.stashAndSwitch({ name: 'other', isRemote: false }, ['added.txt'])

        expect(records.map((record) => [record.typedCommand, record.exitCode])).toEqual([
            ['git stash push --include-untracked -m "main: before switching"', 0],
            ['git switch other', 0]
        ])
        expect(currentBranch()).toBe('other')
    })

    it('applies the stash again when the switch still fails', async () => {
        repository.writeFile('notes.txt', 'changed on main\n')
        repository.writeFile('added.txt', 'untracked on main\n')

        const records = await session.stashAndSwitch({ name: 'other', isRemote: false }, ['notes.txt'])

        expect(records.map((record) => [record.typedCommand, record.exitCode === 0])).toEqual([
            ['git stash push -m "main: before switching"', true],
            ['git switch other', false],
            ['git stash pop', true]
        ])
        expect(currentBranch()).toBe('main')
        expect(readFile('notes.txt')).toBe('changed on main\n')
        expect(stashCount()).toBe(0)
    })

    it('leaves an older stash alone when there was nothing to stash and the switch fails', async () => {
        repository.writeFile('notes.txt', 'stashed earlier\n')
        repository.git('stash', 'push', '-q', '-m', 'earlier')
        repository.writeFile('added.txt', 'untracked on main\n')

        // The path is not reported, so the untracked file stays out of the stash and blocks the switch.
        const records = await session.stashAndSwitch({ name: 'other', isRemote: false }, [])

        expect(records.map((record) => record.typedCommand)).toEqual([
            'git stash push -m "main: before switching"',
            'git switch other'
        ])
        expect(stashCount()).toBe(1)
        expect(readFile('notes.txt')).toBe('main\n')
    })
})
