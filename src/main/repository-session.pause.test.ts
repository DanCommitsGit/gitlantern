import { readFileSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { CommitRequest } from '../shared/commit-options'
import type { Operation } from '../shared/repository-types'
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

describe('a paused rebase in a session', () => {
    let repository: TestRepository
    let session: RepositorySession

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    function shortHashOf(revision: string): string {
        return repository.git('rev-parse', '--short', revision).trim()
    }

    function commitFile(path: string, contents: string, summary: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
        repository.git('commit', '-qm', summary)
    }

    function stageFile(path: string, contents: string): void {
        repository.writeFile(path, contents)
        repository.git('add', path)
    }

    function subjects(): string {
        return repository.git('log', '--topo-order', '--format=%s')
    }

    function changes(): string {
        return repository.git('status', '--porcelain')
    }

    async function readOperation(): Promise<Operation | null> {
        return (await session.readStatus()).operation
    }

    // Runs `git rebase -i`, editing the list with a sed script. A rebase that stops can fail.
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

    function refuseMessages(): void {
        repository.writeExecutable('.git/hooks/commit-msg', '#!/bin/sh\necho refused\nexit 1\n')
    }

    function amendRequest(summary: string, keepMessage = false): CommitRequest {
        return { ...commitRequest(summary, ''), amend: true, keepMessage }
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        repository = createTestRepository()
        commitFile('a.txt', 'a\n', 'First')
        commitFile('b.txt', 'b\n', 'Second')
        commitFile('c.txt', 'c\n', 'Third')
        commitFile('d.txt', 'd\n', 'Fourth')

        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            async (path) => rmSync(path)
        )
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        repository.remove()
    })

    it('reads an edit line, with the commits left', async () => {
        const second = shortHashOf('HEAD~2')
        rebase('1s/^pick/edit/', 'HEAD~3')

        expect(await readOperation()).toMatchObject({
            kind: 'rebase',
            stoppedAt: { shortHash: second, summary: 'Second' },
            message: { summary: '', description: '' },
            changedSinceStopCount: 0,
            hasEarlierWork: false,
            canSkip: false,
            commitsLeft: 2,
            pause: {
                why: 'edit',
                isUntouched: true,
                canSplit: true,
                headMessage: { summary: 'Second', description: '' }
            }
        })
    })

    it('counts changed tracked files until something is committed', async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')
        repository.writeFile('a.txt', 'changed\n')
        repository.writeFile('untracked.txt', 'u\n')
        expect((await readOperation())?.changedSinceStopCount).toBe(1)

        repository.git('commit', '-qam', 'Extra')
        expect(await readOperation()).toMatchObject({
            changedSinceStopCount: 0,
            hasEarlierWork: true,
            pause: { why: 'edit', isUntouched: false, headMessage: { summary: 'Extra' } }
        })
    })

    it('reads a reword that a hook refused as an edit', async () => {
        refuseMessages()
        rebase('1s/^pick/reword/', 'HEAD~3')

        expect((await readOperation())?.pause).toMatchObject({ why: 'edit', isUntouched: true })
    })

    it('reads a break line', async () => {
        const second = shortHashOf('HEAD~2')
        rebase('1a break', 'HEAD~3')

        expect(await readOperation()).toMatchObject({
            commitsLeft: 2,
            pause: {
                why: 'after-commit',
                commit: { shortHash: second, summary: 'Second' },
                isUntouched: true
            }
        })
    })

    it.each([[[]], [['--reschedule-failed-exec']]])('reads a failed exec %j', async (extra) => {
        rebase('1a exec false', ...extra, 'HEAD~3')

        expect(await readOperation()).toMatchObject({
            commitsLeft: 2,
            pause: {
                why: 'command',
                command: 'false',
                // A command GitLantern didn't start, so how it ended isn't known.
                outcome: 'unknown',
                isRescheduled: extra.length > 0
            }
        })
    })

    it('reads a commit that an untracked file keeps from starting', async () => {
        const second = shortHashOf('HEAD~2')
        rebase('1i break', 'HEAD~3')
        repository.writeFile('b.txt', 'in the way\n')
        expect(() => repository.git('rebase', '--continue')).toThrow()

        expect(await readOperation()).toMatchObject({
            commitsLeft: 3,
            pause: {
                why: 'before-commit',
                commit: { shortHash: second, summary: 'Second' }
            }
        })
    })

    it('reads a conflict committed by hand', async () => {
        commitFile('a.txt', 'x\n', 'X')
        commitFile('a.txt', 'y\n', 'Y')
        rebase('1s/^pick/drop/', 'HEAD~2')
        repository.writeFile('a.txt', 'resolved\n')
        repository.git('commit', '-qam', 'Resolved')

        expect(await readOperation()).toMatchObject({
            commitsLeft: 0,
            pause: {
                why: 'after-commit',
                commit: { summary: 'Resolved' },
                isUntouched: false
            }
        })
    })

    it('amends the staged changes with a new message and continues', async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')
        stageFile('extra.txt', 'extra\n')

        const result = await session.amendAndContinue(amendRequest('Second, amended'))

        expect(result).toMatchObject({
            isAmended: true,
            record: { exitCode: 0 },
            amendRecord: { exitCode: 0 }
        })
        expect(subjects()).toBe('Fourth\nThird\nSecond, amended\nFirst\n')
        expect(repository.git('show', '--name-only', '--format=', 'HEAD~2')).toContain('extra.txt')
        expect(await readOperation()).toBeNull()
    })

    it('only continues when the amend would change nothing', async () => {
        const headHash = hashOf('HEAD')
        rebase('1s/^pick/edit/', 'HEAD~3')
        const editedHash = hashOf('HEAD')

        const result = await session.amendAndContinue(amendRequest('Second', true))

        expect(result).toMatchObject({ isAmended: true, amendRecord: null, record: { exitCode: 0 } })
        expect(hashOf('HEAD~2')).toBe(editedHash)
        expect(hashOf('HEAD')).toBe(headHash)
    })

    it("doesn't continue when a hook refuses the amend", async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')
        refuseMessages()

        const result = await session.amendAndContinue(amendRequest('Refused'))

        expect(result).toMatchObject({ isAmended: false, amendRecord: null })
        expect(result.record.output).toContain('refused')
        expect((await readOperation())?.pause).toMatchObject({ why: 'edit' })
        expect(subjects()).toBe('Second\nFirst\n')
    })

    it('refuses to amend and continue outside a pause', async () => {
        await expect(session.amendAndContinue(amendRequest('No'))).rejects.toThrow()
        expect(subjects()).toBe('Fourth\nThird\nSecond\nFirst\n')
    })

    it('keeps an extra commit and continues without a message', async () => {
        rebase('1a break', 'HEAD~3')
        stageFile('extra.txt', 'extra\n')
        await session.commit(commitRequest('Extra', ''))

        const result = await session.continueOperation('', '')

        expect(result.record.exitCode).toBe(0)
        expect(subjects()).toBe('Fourth\nThird\nExtra\nSecond\nFirst\n')
    })

    it("can't split a merge commit", async () => {
        repository.git('switch', '-qc', 'side', 'HEAD~1')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        repository.git('merge', '-q', '--no-ff', '-m', 'Merge side', 'side')
        rebase('$a break', '--rebase-merges', 'HEAD~1')
        // Git has no `edit` line for a merge commit, so the file that marks an edit stop is written here.
        repository.writeFile('.git/rebase-merge/amend', hashOf('HEAD'))

        expect(hashOf('HEAD^2')).toBe(hashOf('side'))
        expect((await readOperation())?.pause).toMatchObject({
            why: 'edit',
            isUntouched: true,
            canSplit: false
        })
    })

    it("can't split the first commit", async () => {
        rebase('1s/^pick/edit/', '--root')

        expect((await readOperation())?.pause).toMatchObject({ why: 'edit', canSplit: false })
        await expect(session.splitCommit()).rejects.toThrow()
    })

    it("can't split after an amend", async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')
        repository.git('commit', '--amend', '-qm', 'Amended')

        expect((await readOperation())?.pause).toMatchObject({ why: 'edit', canSplit: false })
        await expect(session.splitCommit()).rejects.toThrow()
        expect(subjects()).toBe('Amended\nFirst\n')
    })

    it("can't split at a break line", async () => {
        rebase('1a break', 'HEAD~3')

        expect((await readOperation())?.pause).toMatchObject({ canSplit: false })
        await expect(session.splitCommit()).rejects.toThrow()
    })

    it("doesn't split with something staged", async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')
        const headHash = hashOf('HEAD')
        stageFile('extra.txt', 'extra\n')

        await expect(session.splitCommit()).rejects.toThrow('Unstage')
        expect(hashOf('HEAD')).toBe(headHash)
        expect(changes()).toBe('A  extra.txt\n')
    })

    it('takes a commit apart and keeps its new files tracked', async () => {
        repository.writeFile('a.txt', 'changed\n')
        stageFile('new.txt', 'new\n')
        repository.git('add', 'a.txt')
        repository.git('commit', '-qm', 'Both')
        commitFile('later.txt', 'later\n', 'Later')
        rebase('1s/^pick/edit/', 'HEAD~2')

        const record = await session.splitCommit()

        expect(record).toMatchObject({ exitCode: 0 })
        expect(changes()).toBe(' M a.txt\n A new.txt\n')
        expect((await session.readUndoState()).undo).toBeNull()
        expect((await readOperation())?.pause).toMatchObject({ canSplit: false })

        repository.git('add', 'a.txt')
        await session.commit(commitRequest('Change a', ''))
        // Only the added file is left.
        expect(changes()).toBe(' A new.txt\n')
        expect(() => repository.git('rebase', '--continue')).toThrow()

        repository.git('add', 'new.txt')
        await session.commit(commitRequest('Add new', ''))
        await session.continueOperation('', '')

        expect(subjects()).toBe('Later\nAdd new\nChange a\nFourth\nThird\nSecond\nFirst\n')
        expect(await readOperation()).toBeNull()
        expect(changes()).toBe('')
    })

    // Splits a commit that added new.txt and changed a.txt, then commits the change to a.txt.
    async function splitAndCommitAllButNewFile(): Promise<void> {
        repository.writeFile('a.txt', 'changed\n')
        stageFile('new.txt', 'new\n')
        repository.git('add', 'a.txt')
        repository.git('commit', '-qm', 'Both')
        rebase('1s/^pick/edit/', 'HEAD~1')
        await session.splitCommit()
        repository.git('add', 'a.txt')
        await session.commit(commitRequest('Change a', ''))
        repository.git('add', 'new.txt')
    }

    it.each([
        ['unstaging it', () => session.unstageFiles(['new.txt'])],
        ['unstaging all', () => session.unstageAll()],
        [
            'unstaging its only hunk',
            async () => {
                const change = { path: 'new.txt', status: 'A' as const }
                const diff = await session.readDiff(change, true, false, false)
                if (diff.kind !== 'text') throw new Error('Expected a text diff')
                const [hunk] = diff.hunks
                if (hunk === undefined) throw new Error('Expected a hunk')
                return session.applyPatch({ change, operation: 'unstage', hunk, pickedLineIndexes: null })
            }
        ]
    ])('keeps a file of the split commit tracked after %s', async (_description, unstage) => {
        await splitAndCommitAllButNewFile()

        await unstage()

        expect(changes()).toBe(' A new.txt\n')
        expect(() => repository.git('rebase', '--continue')).toThrow()
    })

    it('leaves untracked a file the edited commit lacks', async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')
        repository.writeFile('other.txt', 'other\n')
        await session.stageFiles(['other.txt'], false)

        await session.unstageFiles(['other.txt'])

        expect(changes()).toBe('?? other.txt\n')
    })

    it('continues without an added file that was restored', async () => {
        await splitAndCommitAllButNewFile()
        await session.unstageFiles(['new.txt'])

        await session.restoreFiles(['new.txt'])
        await session.continueOperation('', '')

        expect(changes()).toBe('')
        expect(await readOperation()).toBeNull()
        expect(subjects()).toBe('Change a\nFourth\nThird\nSecond\nFirst\n')
    })

    it('keeps the old path of a renamed file in Changes until the deletion is committed', async () => {
        commitFile('old.txt', '1\n2\n3\n4\n5\n', 'Add old')
        repository.git('mv', 'old.txt', 'new.txt')
        stageFile('new.txt', '1\n2\n3\n4\nfive\n')
        repository.git('commit', '-qm', 'Rename')
        rebase('1s/^pick/edit/', 'HEAD~1')
        await session.splitCommit()
        await session.stageFiles(['new.txt'], false)
        await session.commit(commitRequest('Add new', ''))

        expect(changes()).toBe(' D old.txt\n')
        expect(() => repository.git('rebase', '--continue')).toThrow()
    })

    it('splits a commit in two', async () => {
        stageFile('one.txt', '1\n')
        stageFile('two.txt', '2\n')
        repository.git('commit', '-qm', 'Both')
        commitFile('a.txt', 'later\n', 'Later')
        rebase('1s/^pick/edit/', 'HEAD~2')
        repository.git('reset', '-q', 'HEAD^')
        repository.git('add', 'one.txt')
        await session.commit(commitRequest('One', ''))
        repository.git('add', 'two.txt')
        await session.commit(commitRequest('Two', ''))

        await session.continueOperation('', '')

        expect(subjects()).toBe('Later\nTwo\nOne\nFourth\nThird\nSecond\nFirst\n')
        expect(await readOperation()).toBeNull()
    })

    it('stops at each of two edit lines', async () => {
        const third = shortHashOf('HEAD~1')
        rebase('1,2s/^pick/edit/', 'HEAD~3')

        await session.amendAndContinue(amendRequest('Second, amended'))

        expect(await readOperation()).toMatchObject({
            stoppedAt: { shortHash: third },
            commitsLeft: 1,
            pause: { why: 'edit', isUntouched: true, headMessage: { summary: 'Third' } }
        })
    })

    it('knows at the second stop that a commit was amended at the first', async () => {
        rebase('1,2s/^pick/edit/', 'HEAD~3')
        await session.amendAndContinue(amendRequest('Second', true))
        expect(await readOperation()).toMatchObject({ hasEarlierWork: false })
        repository.git('rebase', '--abort')

        rebase('1,2s/^pick/edit/', 'HEAD~3')
        await session.amendAndContinue(amendRequest('Second, amended'))
        expect(await readOperation()).toMatchObject({ hasEarlierWork: true, pause: { isUntouched: true } })
    })

    it('knows at a conflict that an earlier conflict was resolved', async () => {
        for (const text of ['x', 'y', 'z']) commitFile('a.txt', `${text}\n`, text)
        rebase('1d', 'HEAD~3')
        expect(await readOperation()).toMatchObject({ hasEarlierWork: false, canSkip: true })
        stageFile('a.txt', 'resolved\n')

        await session.continueOperation('y', '')

        expect(await readOperation()).toMatchObject({ hasEarlierWork: true, stoppedAt: { summary: 'z' } })
    })

    it('counts the steps of a pull as the rebase itself', async () => {
        // `git pull --rebase=interactive` runs its rebase with this set.
        process.env['GIT_REFLOG_ACTION'] = 'pull -q --rebase=interactive'
        try {
            rebase('1s/^pick/edit/', 'HEAD~3')
        } finally {
            delete process.env['GIT_REFLOG_ACTION']
        }

        expect(await readOperation()).toMatchObject({ hasEarlierWork: false, pause: { isUntouched: true } })
    })

    it('pauses in a rebase onto another branch', async () => {
        repository.git('switch', '-qc', 'side', 'HEAD~2')
        commitFile('side.txt', 'side\n', 'Side')
        repository.git('switch', '-q', 'main')
        rebase('1s/^pick/edit/', 'side')

        const operation = await readOperation()
        expect(operation).toMatchObject({ oursName: 'side', theirsName: 'main', pause: { why: 'edit' } })
        expect(operation?.inPlace).toBeUndefined()
        await session.continueOperation('', '')
        expect(subjects()).toBe('Fourth\nThird\nSide\nSecond\nFirst\n')
    })

    it('adds no Undo step for a reset at a pause', async () => {
        rebase('1s/^pick/edit/', 'HEAD~3')

        await session.softResetLastCommit()
        await session.resetBranch({ commitHash: hashOf('HEAD'), mode: 'mixed' })

        expect((await session.readUndoState()).undo).toBeNull()
    })

    it('adds no Undo step for a commit at a pause', async () => {
        rebase('1a break', 'HEAD~3')
        stageFile('extra.txt', 'extra\n')

        await session.commit(commitRequest('Extra', ''))

        expect((await session.readUndoState()).undo).toBeNull()
    })

    it('stages changes from before the rebase again at the end', async () => {
        stageFile('a.txt', 'staged\n')
        rebase('1s/^pick/edit/', '--autostash', 'HEAD~3')

        await session.continueOperation('', '')

        expect(changes()).toBe('M  a.txt\n')
    })

    it('undoes a whole drop after its conflict and one more commit were committed by hand', async () => {
        commitFile('a.txt', 'x\n', 'X')
        commitFile('a.txt', 'y\n', 'Y')
        const headHash = hashOf('HEAD')
        await session.dropCommit({ commitHash: hashOf('HEAD~1'), headHash, movesOtherBranches: false })
        repository.writeFile('a.txt', 'resolved\n')
        repository.git('commit', '-qam', 'Resolved')
        stageFile('extra.txt', 'extra\n')

        await session.commit(commitRequest('Extra', ''))
        await session.continueOperation('', '')

        expect(await session.undo('undo')).toMatchObject({
            kind: 'done',
            label: expect.stringMatching(/^drop /)
        })
        expect(hashOf('HEAD')).toBe(headHash)
        expect(readFileSync(join(repository.path, 'a.txt'), 'utf8').trim()).toBe('y')
    })
})
