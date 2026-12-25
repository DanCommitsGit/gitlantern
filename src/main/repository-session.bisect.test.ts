import { describe, expect, it } from 'vitest'
import type { TestRepository } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { setUpUndo } from './test-undo'

describe('a bisect', () => {
    let repository: TestRepository
    let session: RepositorySession
    const { commitFile, untilRecorded, expectDone } = setUpUndo(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    it('turns Undo off, and keeps the steps from before for after it ends', async () => {
        commitFile('notes.txt', 'second\n', 'Second')
        commitFile('notes.txt', 'third\n', 'Third')
        await session.createBranch('fix')
        await untilRecorded()
        const before = await session.readUndoState()

        await session.typedCommands.run('git bisect start HEAD HEAD~2', {
            confirmedQuestions: [],
            trustedFolders: []
        })
        await expect.poll(() => session.typedCommands.readState()?.isRunning, { timeout: 30_000 }).toBe(false)
        expect((await session.readStatus()).bisect?.step).toBe('test')
        await session.bisectStep('good')
        await session.createBranch('during')
        expect(await session.undo('undo')).toMatchObject({ kind: 'refused', reason: 'a bisect runs' })

        await session.bisectStep('reset')
        expect((await session.readStatus()).bisect).toBeNull()
        expect(await session.readUndoState()).toEqual(before)
        repository.git('switch', '-q', 'fix')
        await expectDone(session.undo('undo'))
    })
})
