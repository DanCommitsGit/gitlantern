import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { DropResult } from '../shared/rewrite-types'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import { sedTodoEditor } from './git/test-todo-editor'

// Ten lines, with the given ones replaced, so changes to different lines merge.
function lines(replaced: Record<number, string> = {}): string {
    return Array.from({ length: 10 }, (_, index) => `${replaced[index + 1] ?? index + 1}\n`).join('')
}

describe('dropping a commit in a session', () => {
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

    // Everything uncommitted: what is staged, what isn't, and the untracked files.
    function changes(): string {
        return (
            repository.git('status', '--porcelain') +
            repository.git('diff') +
            repository.git('diff', '--cached')
        ).replace(/^index .*\n/gm, '')
    }

    function makeChanges(): void {
        repository.writeFile('staged.txt', 'staged\n')
        repository.git('add', 'staged.txt')
        repository.writeFile('partly.txt', lines({ 1: 'staged' }))
        repository.git('add', 'partly.txt')
        repository.writeFile('partly.txt', lines({ 1: 'staged', 9: 'unstaged' }))
        repository.writeFile('unstaged.txt', 'unstaged\n')
        repository.writeFile('untracked.txt', 'untracked\n')
    }

    async function drop(revision: string, movesOtherBranches = false): Promise<DropResult> {
        return session.dropCommit({
            commitHash: hashOf(revision),
            headHash: hashOf('HEAD'),
            movesOtherBranches
        })
    }

    async function undoAndRedo(): Promise<void> {
        const after = { head: hashOf('HEAD'), changes: changes() }
        expect(await session.undo('undo')).toMatchObject({
            kind: 'done',
            label: expect.stringMatching(/^drop /)
        })
        const undone = hashOf('HEAD')
        expect(undone).not.toBe(after.head)
        expect(await session.undo('redo')).toMatchObject({ kind: 'done' })
        expect({ head: hashOf('HEAD'), changes: changes() }).toEqual(after)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // X and "Same line" change line 5 of notes.txt one after the other, so dropping X conflicts.
    beforeEach(async () => {
        repository = createTestRepository()
        repository.writeFile('staged.txt', 'first\n')
        repository.writeFile('unstaged.txt', 'first\n')
        repository.writeFile('partly.txt', lines())
        repository.writeFile('notes.txt', lines())
        repository.git('add', '.')
        repository.git('commit', '-qm', 'First')
        commitFile('notes.txt', lines({ 5: 'x' }), 'X')
        commitFile('notes.txt', lines({ 5: 'same line' }), 'Same line')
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

    it('drops the newest commit and can be undone', async () => {
        makeChanges()
        const before = changes()

        const result = await drop('HEAD')

        expect(result).toMatchObject({ isStopped: false, hasStashConflict: false })
        expect(subjects()).toBe('Same line\nX\nFirst\n')
        expect(changes()).toBe(before)
        await undoAndRedo()
    })

    it('moves the branches above the dropped commit, and leaves one at it', async () => {
        repository.git('branch', 'at-dropped', 'HEAD~1')
        repository.git('branch', 'above', 'HEAD')
        const atDropped = hashOf('at-dropped')
        commitFile('new.txt', 'new\n', 'New')

        expect((await session.readDropDetails(atDropped)).movableBranches).toEqual(['above'])
        const result = await drop(atDropped, true)

        expect(result).toMatchObject({ isStopped: false, record: { exitCode: 0 } })
        expect(hashOf('at-dropped')).toBe(atDropped)
        expect(hashOf('above')).toBe(hashOf('HEAD~1'))
        await undoAndRedo()
    })

    it('drops the first commit', async () => {
        repository.git('rm', '-q', 'other.txt')
        repository.git('commit', '-qm', 'Remove other')
        commitFile('new.txt', 'new\n', 'New')
        repository.git('switch', '-q', '--orphan', 'second')
        commitFile('a.txt', 'a\n', 'A')
        commitFile('b.txt', 'b\n', 'B')
        await session.open(repository.path)

        const result = await drop('HEAD~1')

        expect(result.record.typedCommand).toBe('git rebase -i --root')
        expect(subjects()).toBe('B\n')
        expect(repository.git('ls-tree', '--name-only', 'HEAD')).toBe('b.txt\n')
        await undoAndRedo()
    })

    it('keeps a renamed file and brings back a deleted one', async () => {
        repository.git('rm', '-q', 'staged.txt')
        repository.git('commit', '-qm', 'Delete')
        repository.git('mv', 'unstaged.txt', 'renamed.txt')
        repository.git('commit', '-qm', 'Rename')

        await drop('HEAD~1')

        expect(read('staged.txt')).toBe('first\n')
        expect(read('renamed.txt')).toBe('first\n')
        expect(subjects()).toBe('Rename\nOther\nSame line\nX\nFirst\n')
        await undoAndRedo()
    })

    it('leaves out a later commit that has nothing left', async () => {
        repository.git('revert', '--no-edit', 'HEAD~1')
        repository.git('revert', '--no-edit', 'HEAD')
        repository.git('reset', '-q', '--hard', 'HEAD~1')

        await drop('HEAD~2')
        // "Same line" is dropped here, and its revert has nothing left to take back.
        expect(subjects()).toBe('Other\nX\nFirst\n')
        await undoAndRedo()
    })

    it('stashes a changed file that is in the way and stages it again', async () => {
        commitFile('partly.txt', lines({ 9: 'committed' }), 'Ninth')
        repository.writeFile('partly.txt', lines({ 1: 'staged', 9: 'committed' }))
        repository.git('add', 'partly.txt')
        repository.writeFile('untracked.txt', 'untracked\n')
        repository.git('branch', 'keep')

        expect(await session.readDropPreview(hashOf('HEAD'))).toEqual({
            expectedConflicts: [],
            willStash: true
        })
        const result = await drop('HEAD')

        expect(result).toMatchObject({ isStopped: false, hasStashConflict: false })
        expect(repository.git('show', ':partly.txt')).toBe(lines({ 1: 'staged' }))
        expect(repository.git('stash', 'list')).toBe('')
        await undoAndRedo()
    })

    it('says so when stashed changes conflict, and keeps the stash and older steps', async () => {
        await session.createTag({ name: 'old-tag', commitHash: hashOf('HEAD'), message: null })
        repository.writeFile('other.txt', 'changed\n')

        const result = await drop('HEAD')

        expect(result).toMatchObject({ isStopped: false, hasStashConflict: true })
        expect(subjects()).toBe('Same line\nX\nFirst\n')
        expect(repository.git('stash', 'show', '-p')).toContain('+changed')
        expect(await session.undo('undo')).toMatchObject({
            kind: 'refused',
            label: 'create tag old-tag',
            reason: 'resolve the conflicts first',
            historyCleared: false
        })
        expect(repository.git('tag')).toContain('old-tag')
    })

    it('keeps an older branch action when Undo is refused over a conflict', async () => {
        await session.createBranchAt({
            name: 'old-branch',
            commitHash: hashOf('HEAD'),
            switchToBranch: false
        })
        repository.writeFile('other.txt', 'changed\n')
        await drop('HEAD')

        expect(await session.undo('undo')).toMatchObject({
            kind: 'refused',
            label: 'create branch old-branch',
            reason: 'resolve the conflicts first'
        })
        expect(repository.git('branch', '--list', 'old-branch')).toContain('old-branch')
        expect((await session.readUndoState()).undo?.label).toBe('create branch old-branch')
    })

    it('changes nothing when an untracked file is in the way', async () => {
        repository.git('rm', '-q', 'staged.txt')
        repository.git('commit', '-qm', 'Delete')
        repository.writeFile('staged.txt', 'untracked\n')
        const headHash = hashOf('HEAD')

        const result = await drop('HEAD')

        expect(result.record.exitCode).not.toBe(0)
        expect(result.record.output).toContain('staged.txt')
        expect(hashOf('HEAD')).toBe(headHash)
        expect(read('staged.txt')).toBe('untracked\n')
        expect(repository.git('stash', 'list')).toBe('')
    })

    it('stops without a conflict when an untracked file is in the way of a later commit', async () => {
        commitFile('new.txt', 'new\n', 'Add the file')
        repository.git('rm', '-q', 'new.txt')
        repository.git('commit', '-qm', 'Delete the file')
        repository.writeFile('new.txt', 'untracked\n')
        await drop('HEAD~4')
        repository.writeFile('notes.txt', lines({ 5: 'resolved' }))
        repository.git('add', 'notes.txt')

        const stopped = await session.continueOperation('Same line', '')

        expect(stopped.record.output).toContain('new.txt')
        expect((await session.readStatus()).operation).toMatchObject({ kind: 'rebase' })
        expect(read('new.txt')).toBe('untracked\n')

        rmSync(join(repository.path, 'new.txt'))
        await session.continueOperation('', '')
        expect((await session.readStatus()).operation).toBeNull()
    })

    it('refuses the only commit, and dropping that would leave no commits', async () => {
        repository.git('switch', '-q', '--orphan', 'second')
        commitFile('a.txt', 'a\n', 'A')
        await session.open(repository.path)
        await expect(drop('HEAD')).rejects.toThrow("The only commit can't be dropped")
        repository.git('revert', '--no-edit', 'HEAD')

        await expect(drop('HEAD~1')).rejects.toThrow('Dropping this commit would leave no commits')
        expect(subjects()).toBe('Revert "A"\nA\n')
    })

    async function dropConflicting(movesOtherBranches = false): Promise<DropResult> {
        const result = await drop('HEAD~2', movesOtherBranches)
        expect(result).toMatchObject({ isStopped: true, hasConflicts: true })
        return result
    }

    async function resolveAndContinue(): Promise<{ hasStashConflict: boolean }> {
        repository.writeFile('notes.txt', lines({ 5: 'resolved' }))
        repository.git('add', 'notes.txt')
        const result = await session.continueOperation('Same line', '')
        expect(result.record.exitCode).toBe(0)
        return result
    }

    it('calls a rebase onto its own history in place, also with --root and no branch', async () => {
        repository.git('switch', '-q', '--detach')
        const conflictingDrop = (): string =>
            repository.git('-c', 'core.editor=true', 'rebase', '--onto', 'HEAD~3', 'HEAD~2', 'HEAD')
        expect(conflictingDrop).toThrow()
        expect((await session.readStatus()).operation?.inPlace).toEqual({ branchName: null })
        repository.git('rebase', '--abort')

        repository.git('switch', '-q', 'main')
        const droppedHash = hashOf('HEAD~2')
        process.env['GIT_SEQUENCE_EDITOR'] = sedTodoEditor(
            repository.path,
            `/^pick ${droppedHash.slice(0, 7)}/d`
        )
        try {
            expect(() => repository.git('rebase', '-i', '--root')).toThrow()
        } finally {
            delete process.env['GIT_SEQUENCE_EDITOR']
        }
        expect((await session.readStatus()).operation?.inPlace).toEqual({ branchName: 'main' })
    })

    it('expects the conflicting files', async () => {
        makeChanges()

        expect(await session.readDropPreview(hashOf('HEAD~2'))).toEqual({
            expectedConflicts: ['notes.txt'],
            willStash: true
        })
    })

    it('stops on a conflict, finishes with Continue and stages again', async () => {
        makeChanges()
        const before = changes()
        repository.git('branch', 'at-x', 'HEAD~2')
        repository.git('branch', 'above', 'HEAD~1')
        const atX = hashOf('at-x')

        await dropConflicting(true)
        expect((await session.readStatus()).operation).toMatchObject({
            kind: 'rebase',
            inPlace: { branchName: 'main' }
        })
        expect(await session.undo('undo')).toMatchObject({ kind: 'nothing-to-do' })
        await resolveAndContinue()

        expect(subjects()).toBe('Other\nSame line\nFirst\n')
        expect(changes()).toBe(before)
        expect(hashOf('at-x')).toBe(atX)
        expect(hashOf('above')).toBe(hashOf('HEAD~1'))
        await undoAndRedo()
    })

    it('puts everything back with Abort', async () => {
        makeChanges()
        const headHash = hashOf('HEAD')
        const before = changes()

        await dropConflicting()
        await session.abortOperation()

        expect(hashOf('HEAD')).toBe(headHash)
        expect(changes()).toBe(before)
        expect(repository.git('stash', 'list')).toBe('')
    })

    it.each(['Continue', 'Abort'])('stages again on %s after the repository was closed', async (command) => {
        makeChanges()
        const before = changes()
        await dropConflicting()
        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await session.checkGit()
        await session.open(repository.path)

        if (command === 'Continue') await resolveAndContinue()
        else await session.abortOperation()

        expect(changes()).toBe(before)
    })

    it('leaves the changes of a rebase onto another branch as git leaves them', async () => {
        repository.git('switch', '-q', '-c', 'side', 'HEAD~2')
        commitFile('notes.txt', lines({ 5: 'side' }), 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('config', 'rebase.autoStash', 'true')
        repository.writeFile('unstaged.txt', 'staged\n')
        repository.git('add', 'unstaged.txt')
        expect(() => repository.git('rebase', 'side')).toThrow()

        await session.abortOperation()

        expect(repository.git('diff', '--cached', '--name-only')).toBe('')
        expect(read('unstaged.txt')).toBe('staged\n')
    })

    // The merge changes line 5 by hand, on top of what "Same line" made it.
    it.each(['Continue', 'Skip'])('stops at changes made by hand in a merge, then %s', async (button) => {
        repository.git('switch', '-q', '-c', 'side')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '--no-commit', 'side')
        repository.writeFile('notes.txt', lines({ 5: 'by hand' }))
        repository.git('add', 'notes.txt')
        repository.git('commit', '-qm', 'Merge side')

        expect((await session.readDropPreview(hashOf('HEAD~2'))).expectedConflicts).toEqual(['notes.txt'])
        expect(await drop('HEAD~2')).toMatchObject({ isStopped: true, hasConflicts: true })
        const operation = (await session.readStatus()).operation!
        expect(operation).toMatchObject({ stoppedAt: { summary: 'Merge side' }, canSkip: true })

        if (button === 'Skip') await session.skipOperation()
        else {
            repository.writeFile('notes.txt', lines({ 5: 'resolved' }))
            repository.git('add', 'notes.txt')
            const { summary, description } = operation.message
            await session.continueOperation(summary, description)
        }

        expect((await session.readStatus()).operation).toBeNull()
        expect(repository.git('log', '-1', '--format=%B').trim()).toBe('Merge side')
        expect(read('notes.txt')).toBe(lines({ 5: button === 'Skip' ? 'x' : 'resolved' }))
    })

    it('names the merged branch as theirs when git stops on a merge', async () => {
        commitFile('other.txt', 'x\n', 'X')
        repository.git('switch', '-q', '-c', 'side')
        commitFile('notes.txt', lines({ 1: 'side', 5: 'same line' }), 'Side')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', lines({ 1: 'main', 5: 'same line' }), 'Main')
        expect(() => repository.git('merge', '-q', 'side')).toThrow()
        repository.writeFile('notes.txt', lines({ 1: 'resolved', 5: 'same line' }))
        repository.git('commit', '-qam', 'Merge side')
        commitFile('other.txt', 'later\n', 'Later')

        await drop('HEAD~3')

        expect((await session.readStatus()).operation).toMatchObject({
            stoppedAt: { summary: 'Merge side' },
            inPlace: { branchName: 'main' },
            mergedName: 'side'
        })
        expect(repository.git('show', ':3:notes.txt')).toBe(lines({ 1: 'side', 5: 'same line' }))
    })

    it('says so after Continue when stashed changes conflict', async () => {
        await session.createTag({ name: 'old-tag', commitHash: hashOf('HEAD'), message: null })
        repository.writeFile('notes.txt', lines({ 5: 'uncommitted' }))

        await dropConflicting()
        const result = await resolveAndContinue()

        expect(result.hasStashConflict).toBe(true)
        expect(repository.git('stash', 'show', '-p')).toContain('+uncommitted')
        expect(await session.undo('undo')).toMatchObject({
            kind: 'refused',
            reason: 'resolve the conflicts first'
        })
    })

    // The included git, with no other program on PATH, so the todo editor can only use what its shell has built in.
    it('runs the rebase with the included git and no other programs on PATH', async () => {
        const path = process.env['PATH']
        process.env['PATH'] = 'C:\\Windows\\System32'
        try {
            session = new RepositorySession(
                createMemoryAppDataStore(),
                createMemorySettingsStore({ gitSource: 'included' })
            )
            await session.checkGit()
            await session.open(repository.path)
            await dropConflicting()
        } finally {
            process.env['PATH'] = path
        }
    })

    it('says why when a pre-rebase hook refuses, and changes nothing', async () => {
        repository.writeExecutable('.git/hooks/pre-rebase', '#!/bin/sh\necho Not now >&2\nexit 1\n')
        makeChanges()
        const before = changes()
        const headHash = hashOf('HEAD')

        const result = await drop('HEAD~2')

        expect(result).toMatchObject({ isStopped: false, newHashes: null })
        expect(result.record.output).toContain('Not now')
        expect(hashOf('HEAD')).toBe(headHash)
        expect(changes()).toBe(before)
    })

    it('signs the new commits when commit.gpgSign is on', async () => {
        repository.writeExecutable(
            '.git/fake-gpg',
            '#!/bin/sh\ncat > /dev/null\nprintf "[GNUPG:] SIG_CREATED \\n" >&2\n' +
                'printf -- "-----BEGIN PGP SIGNATURE-----\\nfake\\n-----END PGP SIGNATURE-----\\n"\n'
        )
        repository.git('config', 'gpg.program', `${repository.path.replaceAll('\\', '/')}/.git/fake-gpg`)
        repository.git('config', 'commit.gpgSign', 'true')

        await drop('HEAD~1')

        expect(repository.git('cat-file', 'commit', 'HEAD')).toContain('gpgsig -----BEGIN PGP SIGNATURE-----')
    })
})
