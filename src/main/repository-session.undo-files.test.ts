import { describe, expect, it } from 'vitest'
import { renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { type TestRepository } from './git/test-repository'
import type { RepositorySession } from './repository-session'
import { setUpUndo } from './test-undo'

describe('undo and redo', () => {
    let repository: TestRepository
    let session: RepositorySession
    const { commitFile, untilRecorded, expectDone, expectRoundTrip } = setUpUndo(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    it('puts back a half-staged file after staging all of it', async () => {
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        await expectRoundTrip(() => session.stageFiles(['notes.txt'], false), 'stage notes.txt')
    })

    it('puts back the staged part of a file after unstaging it', async () => {
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        await expectRoundTrip(() => session.unstageFiles(['notes.txt']), 'unstage notes.txt')
    })

    it('brings back restored changes to a tracked file and a new file', async () => {
        repository.writeFile('notes.txt', 'thrown away\n')
        repository.writeFile('folder/new.txt', 'new\n')
        await expectRoundTrip(() => session.restoreFiles(['notes.txt', 'folder/new.txt']), 'restore 2 files')
    })

    it('brings back a restored file with only its name in the index', async () => {
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')
        await expectRoundTrip(() => session.restoreFiles(['new.txt']), 'restore new.txt')
    })

    it('takes back staging a file with only its name in the index', async () => {
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')
        await expectRoundTrip(() => session.stageFiles(['new.txt'], false), 'stage new.txt')
    })

    it('refuses to take back staging a file that was deleted afterward', async () => {
        repository.writeFile('new.txt', 'new\n')
        repository.git('add', '--intent-to-add', '--', 'new.txt')
        await session.stageFiles(['new.txt'], false)
        await untilRecorded()
        rmSync(join(repository.path, 'new.txt'))

        expect(await session.undo('undo')).toMatchObject({
            kind: 'refused',
            reason: 'new.txt was changed afterward'
        })
        expect(repository.git('status', '--porcelain')).toBe('AD new.txt\n')
    })

    it('takes back restoring a renamed file that is not staged', async () => {
        renameSync(join(repository.path, 'notes.txt'), join(repository.path, 'renamed.txt'))
        repository.git('add', '--intent-to-add', '--', 'renamed.txt')
        await expectRoundTrip(() => session.restoreFiles(['renamed.txt']), 'restore renamed.txt')
    })

    it('brings back a restored hunk', async () => {
        commitFile('long.txt', 'a\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nl\n', 'Long')
        repository.writeFile('long.txt', 'A\nb\nc\nd\ne\nf\ng\nh\ni\nj\nk\nL\n')
        const change = { path: 'long.txt', status: 'M' as const }
        const diff = await session.readDiff(change, false, false, false)
        if (diff.kind !== 'text') throw new Error('Expected a text diff')
        await expectRoundTrip(
            () =>
                session.applyPatch({
                    change,
                    operation: 'restore',
                    hunk: diff.hunks[0],
                    pickedLineIndexes: null
                }),
            'restore hunk in long.txt'
        )
    })

    it('takes back a stashed hunk', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        const change = { path: 'notes.txt', status: 'M' } as const
        const diff = await session.readDiff(change, false, false, false)
        if (diff.kind !== 'text') throw new Error('Expected a text diff')
        await expectRoundTrip(
            () =>
                session.applyPatch({
                    change,
                    operation: 'stash',
                    hunk: diff.hunks[0],
                    pickedLineIndexes: null
                }),
            'stash hunk in notes.txt'
        )
    })

    it('takes back a stash that saved untracked files', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        repository.writeFile('scratch.txt', 'scratch\n')
        const files = ['notes.txt', 'scratch.txt']
        await expectRoundTrip(
            () => session.pushStash({ message: 'half done', files, keepStaged: false }),
            'stash changes'
        )
    })

    it('takes back a stash that left another staged file alone', async () => {
        repository.writeFile('other.txt', 'start\n')
        repository.git('add', 'other.txt')
        repository.git('commit', '-q', '-m', 'Add other')
        repository.writeFile('notes.txt', 'edited\n')
        repository.writeFile('other.txt', 'staged\n')
        repository.git('add', 'other.txt')
        await expectRoundTrip(
            () => session.pushStash({ message: '', files: ['notes.txt'], keepStaged: false }),
            'stash changes'
        )
    })

    it('takes back a stash of some files, one of them ignored', async () => {
        repository.writeFile('.gitignore', 'logs/\n')
        repository.git('add', '.gitignore')
        repository.writeFile('notes.txt', 'edited\n')
        repository.writeFile('logs/today.log', 'log\n')
        await expectRoundTrip(
            () => session.pushStash({ message: '', files: ['notes.txt', 'logs/'], keepStaged: false }),
            'stash changes'
        )
    })

    it('brings back a dropped stash', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        repository.git('stash', 'push', '-q', '-m', 'half done')
        const hash = repository.git('rev-parse', 'stash@{0}').trim()
        await expectRoundTrip(() => session.dropStash({ index: 0, hash }), 'drop stash')
    })

    it('clears what Redo would do once another action runs', async () => {
        repository.writeFile('notes.txt', 'changed\n')
        await session.stageFiles(['notes.txt'], false)
        await expectDone(session.undo('undo'))
        expect((await session.readUndoState()).redo).not.toBeNull()

        repository.writeFile('other.txt', 'other\n')
        await session.stageFiles(['other.txt'], false)

        expect(await session.readUndoState()).toMatchObject({
            undo: { label: 'stage other.txt' },
            redo: null
        })
    })
})
