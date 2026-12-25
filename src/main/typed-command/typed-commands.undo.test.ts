import { existsSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import type { TestRepository } from '../git/test-repository'
import type { RepositorySession } from '../repository-session'
import { typeCommand } from '../test-typed-session'
import { setUpUndo } from '../test-undo'

describe('undo of typed commands', () => {
    let repository: TestRepository
    let session: RepositorySession
    const { commitFile, expectDone, expectRoundTrip } = setUpUndo(
        () => ({ repository, session }),
        (createdRepository, openedSession) => {
            repository = createdRepository
            session = openedSession
        }
    )

    async function succeed(text: string): Promise<void> {
        const state = await typeCommand(session, text)
        expect(state.exitCode, state.output).toBe(0)
    }

    async function roundTrip(text: string): Promise<void> {
        await expectRoundTrip(() => succeed(text), text)
    }

    function commitOnBranch(branchName: string, path: string): void {
        repository.git('switch', '-qc', branchName)
        commitFile(path, `${path}\n`, `Add ${path}`)
        repository.git('switch', '-q', 'main')
    }

    it('brings back what reset --hard discards', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        await roundTrip('git reset --hard')
    })

    it('brings back what clean -fd deletes', async () => {
        repository.writeFile('new/file.txt', 'new\n')
        await roundTrip('git clean -fd')
    })

    it('brings back a dropped stash', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        repository.git('stash')
        await roundTrip('git stash drop')
    })

    it('brings back a deleted branch', async () => {
        commitOnBranch('fix', 'fix.txt')
        await roundTrip('git branch -D fix')
    })

    it('takes back an amend', async () => {
        await roundTrip('git commit --amend -m Again')
    })

    it('takes back a rebase', async () => {
        commitOnBranch('fix', 'fix.txt')
        commitFile('main.txt', 'main\n', 'Main')
        repository.git('switch', '-q', 'fix')
        await roundTrip('git rebase main')
    })

    it('brings back a removed file', async () => {
        await roundTrip('git rm notes.txt')
    })

    it('brings back what checkout -- file discards', async () => {
        repository.writeFile('notes.txt', 'edited\n')
        await roundTrip('git checkout -- notes.txt')
    })

    it('takes back add and commit of one line', async () => {
        repository.writeFile('more.txt', 'more\n')
        await roundTrip('git add . && git commit -m two')
    })

    it('records a command while another program holds the index lock', async () => {
        const lock = join(repository.path, '.git', 'index.lock')
        await succeed('git rm -q notes.txt && touch .git/index.lock')
        expect((await session.readUndoState()).undo).not.toBeNull()

        rmSync(lock)
        await expectDone(session.undo('undo'))
        expect(existsSync(join(repository.path, 'notes.txt'))).toBe(true)
    })

    it('records nothing for a line that only reads', async () => {
        await succeed('git log --oneline')
        expect((await session.readUndoState()).undo).toBeNull()
        expect(existsSync(join(repository.path, '.git', 'index.lock'))).toBe(false)
    })
})
