import { readFileSync } from 'node:fs'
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

describe('rewriting a commit in a session', () => {
    let remote: ReturnType<typeof createBareRemote>
    let repository: TestRepository
    let session: RepositorySession

    function hashOf(revision: string): string {
        return repository.git('rev-parse', revision).trim()
    }

    async function rewordFirstPushedCommit(): Promise<void> {
        const result = await session.rewordCommit({
            commitHash: hashOf('HEAD~1'),
            headHash: hashOf('HEAD'),
            message: { summary: 'Second, reworded', description: '' },
            movesOtherBranches: false
        })
        expect(result.record.exitCode).toBe(0)
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    // Three pushed commits, then a staged, an unstaged and an untracked change.
    beforeEach(async () => {
        remote = createBareRemote()
        repository = createTestRepository()
        repository.git('remote', 'add', 'origin', remote.path)
        for (const summary of ['First', 'Second', 'Third']) {
            repository.writeFile('notes.txt', `${summary}\n`)
            repository.git('add', '.')
            repository.git('commit', '-qm', summary)
        }
        repository.git('push', '-q', '-u', 'origin', 'main')
        repository.writeFile('notes.txt', 'staged\n')
        repository.git('add', 'notes.txt')
        repository.writeFile('notes.txt', 'unstaged\n')
        repository.writeFile('scratch.txt', 'scratch\n')

        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        repository.remove()
        remote.remove()
    })

    it('can be undone, leaving the changes as they were', async () => {
        const headHash = hashOf('HEAD')
        await rewordFirstPushedCommit()

        const outcome = await session.undo('undo')

        expect(outcome).toMatchObject({ kind: 'done', label: expect.stringMatching(/^reword /) })
        expect(hashOf('HEAD')).toBe(headHash)
        expect(repository.git('show', ':notes.txt')).toBe('staged\n')
        expect(readFileSync(join(repository.path, 'notes.txt'), 'utf8')).toBe('unstaged\n')
        expect(readFileSync(join(repository.path, 'scratch.txt'), 'utf8')).toBe('scratch\n')
    })

    it('moves other branches back and forth with Undo and Redo', async () => {
        repository.git('branch', 'fix', 'HEAD~1')
        const oldHash = hashOf('fix')
        await session.rewordCommit({
            commitHash: hashOf('HEAD~1'),
            headHash: hashOf('HEAD'),
            message: { summary: 'Second, reworded', description: '' },
            movesOtherBranches: true
        })
        const newHash = hashOf('fix')
        expect(newHash).toBe(hashOf('HEAD~1'))

        await session.undo('undo')
        expect(hashOf('fix')).toBe(oldHash)

        await session.undo('redo')
        expect(hashOf('fix')).toBe(newHash)
    })

    it("starts the checkbox from git's rebase.updateRefs", async () => {
        expect((await session.readRewriteDetails(hashOf('HEAD'))).movesBranchesByDefault).toBe(false)

        repository.git('config', 'rebase.updateRefs', 'true')

        expect((await session.readRewriteDetails(hashOf('HEAD'))).movesBranchesByDefault).toBe(true)
    })

    it('lets Push replace the old commits with a force push', async () => {
        await rewordFirstPushedCommit()

        expect((await session.readRemoteOnlyCommits()).replacedHere).toBe(true)
    })

    it('leaves no commit marked as lost', async () => {
        repository.git('remote', 'remove', 'origin')
        await rewordFirstPushedCommit()

        const reflog = await session.readReflog({ kind: 'head' }, null)

        expect(reflog.moves.filter((move) => move.isLost)).toEqual([])
    })

    async function squashLastPushedCommit(): Promise<void> {
        const result = await session.squashCommit({
            commitHash: hashOf('HEAD'),
            headHash: hashOf('HEAD'),
            message: { summary: 'Second and third', description: '' },
            movesOtherBranches: false
        })
        expect(result.record.exitCode).toBe(0)
    }

    it('can undo a squash, restoring both commits and leaving the changes as they were', async () => {
        const headHash = hashOf('HEAD')
        await squashLastPushedCommit()

        const outcome = await session.undo('undo')

        expect(outcome).toMatchObject({ kind: 'done', label: expect.stringMatching(/^squash .* into /) })
        expect(hashOf('HEAD')).toBe(headHash)
        expect(repository.git('show', ':notes.txt')).toBe('staged\n')
        expect(readFileSync(join(repository.path, 'notes.txt'), 'utf8')).toBe('unstaged\n')
    })

    it('lets Push replace squashed commits with a force push', async () => {
        await squashLastPushedCommit()

        expect((await session.readRemoteOnlyCommits()).replacedHere).toBe(true)
    })

    it('marks only the later of two squashed commits as lost', async () => {
        // Commits made in the same second share an author date, which is how a copy is recognized.
        repository.git('reset', '-q', '--soft', 'HEAD~1')
        repository.git('commit', '-q', '-m', 'Third', '--date=2026-03-03T00:00:00Z', '--', 'notes.txt')
        repository.git('remote', 'remove', 'origin')
        const thirdHash = hashOf('HEAD')
        await squashLastPushedCommit()

        const reflog = await session.readReflog({ kind: 'head' }, null)

        const lost = reflog.moves.filter((move) => move.isLost).map((move) => move.commit.hash)
        expect(lost).toContain(thirdHash)
        expect(lost).not.toContain(hashOf('HEAD@{1}~1'))
    })
})
