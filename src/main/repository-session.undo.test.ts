import { describe, expect, it } from 'vitest'
import { commitRequest, createTestRepository, type TestRepository } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { setUpUndo } from './test-undo'

describe('undo and redo', () => {
    let repository: TestRepository
    let session: RepositorySession
    const { commitFile, repositoryState, expectDone, expectRoundTrip } = setUpUndo(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    it('has nothing to undo or redo at first', async () => {
        expect(await session.readUndoState()).toEqual({ undo: null, redo: null })
        expect(await session.undo('undo')).toEqual({ kind: 'nothing-to-do' })
    })

    it('forgets an action still being recorded when the repository closes', async () => {
        repository.writeFile('notes.txt', 'changed\n')
        await session.stageFiles(['notes.txt'], false)
        session.close()

        expect(await session.readUndoState()).toEqual({ undo: null, redo: null })
    })

    it('takes back a commit and gives back its message', async () => {
        repository.writeFile('notes.txt', 'changed\n')
        repository.git('add', 'notes.txt')
        await expectRoundTrip(
            () => session.commit(commitRequest('Change notes', 'Why')),
            'commit “Change notes”'
        )

        const outcome = await session.undo('undo')
        expect(outcome).toMatchObject({
            kind: 'done',
            commitMessage: { summary: 'Change notes', description: 'Why' },
            records: [{ typedCommand: expect.stringMatching(/^git reset --soft [0-9a-f]{7}$/), exitCode: 0 }]
        })
    })

    it('takes back an amend', async () => {
        repository.writeFile('more.txt', 'more\n')
        repository.git('add', 'more.txt')
        await expectRoundTrip(
            () => session.commit({ ...commitRequest('Start again', ''), amend: true }),
            'amend the last commit'
        )
    })

    it('takes back the first commit in a new repository', async () => {
        repository.remove()
        repository = createTestRepository()
        await session.open(repository.path)
        repository.writeFile('first.txt', 'first\n')
        repository.git('add', 'first.txt')
        await expectRoundTrip(() => session.commit(commitRequest('First', '')), 'commit “First”')
    })

    it('switches back, keeping changes the switch carried', async () => {
        repository.git('switch', '-qc', 'fix')
        commitFile('fix.txt', 'fix\n', 'Fix')
        repository.git('switch', '-q', 'main')
        repository.writeFile('notes.txt', 'local edit\n')
        await expectRoundTrip(() => session.switchBranch({ name: 'fix', isRemote: false }), 'switch to fix')
    })

    it('writes what moved HEAD into the reflog', async () => {
        const newestReflogMessage = (): string =>
            repository.git('log', '-g', '-1', '--format=%gs', 'HEAD').trim()
        repository.git('branch', 'fix')
        await session.switchBranch({ name: 'fix', isRemote: false })

        await expectDone(session.undo('undo'))
        expect(newestReflogMessage()).toBe('undo: moving from fix to main')
        await expectDone(session.undo('redo'))
        expect(newestReflogMessage()).toBe('redo: moving from main to fix')

        const commitHash = repository.git('rev-parse', 'HEAD').trim()
        repository.git('switch', '-q', 'main')
        await session.switchBranch({ name: commitHash, isRemote: false, isCommit: true })
        await expectDone(session.undo('undo'))
        await expectDone(session.undo('redo'))
        expect(newestReflogMessage()).toBe(`redo: moving from main to ${commitHash.slice(0, 7)}`)
    })

    it('takes back a merge commit', async () => {
        repository.git('switch', '-qc', 'fix')
        commitFile('fix.txt', 'fix\n', 'Fix')
        repository.git('switch', '-q', 'main')
        commitFile('main.txt', 'main\n', 'Main')
        await expectRoundTrip(
            () =>
                session.joinBranch({
                    join: 'merge',
                    branchName: 'fix',
                    fastForward: 'allowed',
                    message: 'Merge fix'
                }),
            'merge fix into main'
        )
    })

    it('brings back the changes a hard reset threw away', async () => {
        const startHash = repository.git('rev-parse', 'HEAD').trim()
        commitFile('notes.txt', 'second\n', 'Second')
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        await expectRoundTrip(
            () => session.resetBranch({ mode: 'hard', commitHash: startHash }),
            `reset main to ${startHash.slice(0, 7)}`
        )
    })

    it('takes back a rename', async () => {
        repository.git('branch', 'fix')
        await expectRoundTrip(() => session.renameBranch('fix', 'fixed'), 'rename fix to fixed')
    })

    it('brings back a deleted annotated tag', async () => {
        repository.git('tag', '-a', 'v1', '-m', 'Version 1')
        await expectRoundTrip(() => session.deleteTag('v1', false), 'delete tag v1')
    })

    it('records nothing for an action that changed nothing', async () => {
        await session.switchBranch({ name: 'missing', isRemote: false })
        expect((await session.readUndoState()).undo).toBeNull()
    })

    it('takes back a merge that stopped on a conflict once Continue finishes it', async () => {
        repository.git('switch', '-qc', 'fix')
        commitFile('notes.txt', 'fix\n', 'Fix')
        repository.git('switch', '-q', 'main')
        commitFile('notes.txt', 'main\n', 'Main')
        const before = repositoryState()
        await session.joinBranch({
            join: 'merge',
            branchName: 'fix',
            fastForward: 'allowed',
            message: 'Merge fix'
        })
        repository.writeFile('notes.txt', 'both\n')
        repository.git('add', 'notes.txt')

        await session.continueOperation('Merge fix', '')

        expect((await session.readUndoState()).undo?.label).toBe('merge fix into main')
        await expectDone(session.undo('undo'))
        expect(repositoryState()).toEqual(before)
    })
})
