import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('merging, squashing and rebasing branches', () => {
    let repository: TestRepository
    let session: RepositorySession

    function commitFile(path: string, contents: string, message: string): void {
        repository.writeFile(path, contents)
        repository.git('add', '--', path)
        repository.git('commit', '-qm', message)
    }

    function subjects(): string[] {
        return repository.git('log', '--format=%s').trim().split('\n')
    }

    function stashCount(): number {
        return repository
            .git('stash', 'list')
            .split('\n')
            .filter((line) => line !== '').length
    }

    async function openSession(squashMessage: 'commit-subjects' | 'git' = 'commit-subjects'): Promise<void> {
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed', squashMessage })
        )
        await session.checkGit()
        await session.open(repository.path)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // "feature" adds two files in two commits after Start. main is checked out at Start.
    beforeEach(async () => {
        repository = createTestRepository()
        commitFile('notes.txt', 'start\n', 'Start')
        repository.git('switch', '-qc', 'feature')
        commitFile('one.txt', 'one\n', 'Add one')
        commitFile('two.txt', 'two\n', 'Add two')
        repository.git('switch', '-q', 'main')
        await openSession()
    })

    afterEach(() => {
        repository.remove()
    })

    describe('merge preview', () => {
        it('says a branch ahead of the current one can fast-forward without conflicts', async () => {
            expect(await session.readMergePreview('feature')).toEqual({
                message: "Merge branch 'feature'",
                isMerged: false,
                canFastForward: true,
                fastForward: 'allowed',
                conflictingPaths: []
            })
        })

        it('names the files that would conflict, without touching the working tree', async () => {
            commitFile('one.txt', 'main\n', 'Add one on main')

            const preview = await session.readMergePreview('feature')

            expect(preview).toMatchObject({
                isMerged: false,
                canFastForward: false,
                conflictingPaths: ['one.txt']
            })
            expect(repository.git('status', '--porcelain')).toBe('')
        })

        it("names the folder when git can't tell where it was renamed to", async () => {
            commitFile('docs/a.txt', 'first\nfile\n', 'Add a')
            commitFile('docs/b.txt', 'second\nfile\n', 'Add b')
            repository.git('switch', '-qc', 'split')
            repository.writeFile('guides/.keep', '')
            repository.writeFile('notes/.keep', '')
            repository.git('mv', 'docs/a.txt', 'guides/a.txt')
            repository.git('mv', 'docs/b.txt', 'notes/b.txt')
            repository.git('commit', '-qm', 'Split docs')
            repository.git('switch', '-q', 'main')
            commitFile('docs/c.txt', 'third\n', 'Add c')

            expect((await session.readMergePreview('split')).conflictingPaths).toEqual(['docs/'])
        })

        it('says when the current branch already has every commit', async () => {
            repository.git('merge', '-q', 'feature')

            expect(await session.readMergePreview('feature')).toMatchObject({
                isMerged: true,
                canFastForward: false,
                conflictingPaths: []
            })
        })

        it.each([
            ['true', 'allowed'],
            ['false', 'never'],
            ['0', 'never'],
            ['only', 'only'],
            ['sometimes', 'allowed']
        ])('reads merge.ff=%s as %s', async (value, fastForward) => {
            repository.git('config', 'merge.ff', value)

            expect((await session.readMergePreview('feature')).fastForward).toBe(fastForward)
        })

        it('names the current branch in the message when git does', async () => {
            repository.git('switch', '-qc', 'release')

            expect((await session.readMergePreview('feature')).message).toBe(
                "Merge branch 'feature' into release"
            )
        })
    })

    it('fast-forwards when allowed, making no merge commit', async () => {
        const result = await session.joinBranch({
            join: 'merge',
            branchName: 'feature',
            fastForward: 'allowed',
            message: null
        })

        expect(result.record).toMatchObject({ typedCommand: 'git merge --ff feature', exitCode: 0 })
        expect(subjects()).toEqual(['Add two', 'Add one', 'Start'])
    })

    it('makes a merge commit with the edited message, lines starting with # included', async () => {
        const message = 'Bring in feature\n\n# Not a comment\nMore detail'

        const result = await session.joinBranch({
            join: 'merge',
            branchName: 'feature',
            fastForward: 'never',
            message
        })

        expect(result.record.exitCode).toBe(0)
        expect(repository.git('log', '-1', '--format=%B').trimEnd()).toBe(message)
        expect(repository.git('rev-list', '--parents', '-n', '1', 'HEAD').trim().split(' ')).toHaveLength(3)
    })

    it('does not treat a branch named like an option as one', async () => {
        const result = await session.joinBranch({ join: 'rebase', branchName: '--root' })

        expect(result.record.exitCode).not.toBe(0)
        expect(subjects()).toEqual(['Start'])
    })

    it('squashes the branch into staged changes, with its commit subjects as the message', async () => {
        const result = await session.joinBranch({ join: 'squash', branchName: 'feature' })

        expect(result.record).toMatchObject({ typedCommand: 'git merge --squash --ff feature', exitCode: 0 })
        expect(result.squashMessage).toEqual({ summary: 'feature', description: '- Add one\n- Add two' })
        expect(repository.git('diff', '--cached', '--name-only').trim().split('\n')).toEqual([
            'one.txt',
            'two.txt'
        ])
        expect(subjects()).toEqual(['Start'])
    })

    it("uses git's squash message when that setting is picked", async () => {
        await openSession('git')

        const result = await session.joinBranch({ join: 'squash', branchName: 'feature' })

        expect(result.squashMessage?.summary).toBe('Squashed commit of the following:')
        expect(result.squashMessage?.description).toContain('    Add one')
    })

    it.each(['false', 'only'])('squashes a diverged branch when merge.ff is %s', async (value) => {
        repository.git('config', 'merge.ff', value)
        commitFile('main.txt', 'main\n', 'Add main')

        const result = await session.joinBranch({ join: 'squash', branchName: 'feature' })

        expect(result.record.exitCode).toBe(0)
        expect(repository.git('diff', '--cached', '--name-only').trim().split('\n')).toEqual([
            'one.txt',
            'two.txt'
        ])
    })

    it('rebases the current branch onto the branch', async () => {
        commitFile('main.txt', 'main\n', 'Add main')

        const result = await session.joinBranch({ join: 'rebase', branchName: 'feature' })

        expect(result.record).toMatchObject({ typedCommand: 'git rebase feature', exitCode: 0 })
        expect(subjects()).toEqual(['Add main', 'Add two', 'Add one', 'Start'])
    })

    describe('when git stops on a conflict', () => {
        beforeEach(() => {
            commitFile('one.txt', 'main\n', 'Add one on main')
        })

        it('reports a stopped merge, and aborting it puts main back', async () => {
            const result = await session.joinBranch({
                join: 'merge',
                branchName: 'feature',
                fastForward: 'allowed',
                message: "Merge branch 'feature'"
            })

            expect(result).toMatchObject({ isStopped: true, hasConflicts: true, isBlockedByChanges: false })
            const abort = await session.abortBranchJoin('merge')
            expect(abort).toMatchObject({ typedCommand: 'git merge --abort', exitCode: 0 })
            expect(repository.git('status', '--porcelain')).toBe('')
        })

        it('reports a stopped squash, which git reset --merge undoes', async () => {
            const result = await session.joinBranch({ join: 'squash', branchName: 'feature' })

            expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
            const abort = await session.abortBranchJoin('squash')
            expect(abort).toMatchObject({ typedCommand: 'git reset --merge', exitCode: 0 })
            expect(repository.git('status', '--porcelain')).toBe('')
        })

        it('reports a stopped rebase, and aborting it puts main back', async () => {
            const result = await session.joinBranch({ join: 'rebase', branchName: 'feature' })

            expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
            const abort = await session.abortBranchJoin('rebase')
            expect(abort).toMatchObject({ typedCommand: 'git rebase --abort', exitCode: 0 })
            expect(subjects()).toEqual(['Add one on main', 'Start'])
            expect(existsSync(join(repository.path, '.git', 'rebase-merge'))).toBe(false)
        })
    })

    describe('when changed files are in the way', () => {
        it('reports a rebase refused over unstaged changes, though git names no files', async () => {
            repository.writeFile('notes.txt', 'changed\n')

            const result = await session.joinBranch({ join: 'rebase', branchName: 'feature' })

            expect(result).toMatchObject({ isStopped: false, isBlockedByChanges: true, overwrittenPaths: [] })
        })

        it('names an untracked file a merge would overwrite, and stashes it to merge', async () => {
            repository.writeFile('one.txt', 'untracked\n')
            const request = {
                join: 'merge',
                branchName: 'feature',
                fastForward: 'allowed',
                message: null
            } as const

            const refused = await session.joinBranch(request)
            expect(refused).toMatchObject({ isBlockedByChanges: true, overwrittenPaths: ['one.txt'] })

            const { records, result } = await session.stashAndJoinBranch(request, refused.overwrittenPaths)
            expect(records.map((record) => [record.typedCommand, record.exitCode])).toEqual([
                ['git stash push --include-untracked -m "main: before merging"', 0],
                ['git merge --ff feature', 0]
            ])
            expect(result?.record.exitCode).toBe(0)
            expect(stashCount()).toBe(1)
        })

        it('stashes unstaged changes to rebase', async () => {
            commitFile('main.txt', 'main\n', 'Add main')
            repository.writeFile('notes.txt', 'changed\n')

            const { records } = await session.stashAndJoinBranch(
                { join: 'rebase', branchName: 'feature' },
                []
            )

            expect(records.map((record) => [record.typedCommand, record.exitCode])).toEqual([
                ['git stash push -m "main: before rebasing"', 0],
                ['git rebase feature', 0]
            ])
            expect(readFileSync(join(repository.path, 'notes.txt'), 'utf8')).toBe('start\n')
        })

        it('applies the stash again when git still refuses', async () => {
            repository.writeFile('one.txt', 'untracked\n')
            repository.writeFile('notes.txt', 'changed\n')
            const request = {
                join: 'merge',
                branchName: 'feature',
                fastForward: 'allowed',
                message: null
            } as const

            // Without the untracked file's path, the stash leaves it in the way.
            const { records, result } = await session.stashAndJoinBranch(request, [])

            expect(records.map((record) => [record.typedCommand, record.exitCode === 0])).toEqual([
                ['git stash push -m "main: before merging"', true],
                ['git merge --ff feature', false],
                ['git stash pop', true]
            ])
            expect(result?.isStopped).toBe(false)
            expect(readFileSync(join(repository.path, 'notes.txt'), 'utf8')).toBe('changed\n')
            expect(stashCount()).toBe(0)
        })
    })
})
