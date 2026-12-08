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

describe('remotes in a repository session', () => {
    let origin: ReturnType<typeof createBareRemote>
    let backup: ReturnType<typeof createBareRemote>
    let repository: TestRepository
    let session: RepositorySession

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        origin = createBareRemote()
        backup = createBareRemote()
        repository = createTestRepository()
        repository.git('remote', 'add', 'origin', origin.path)
        repository.git('remote', 'add', 'backup', backup.path)
        repository.git('commit', '-q', '--allow-empty', '-m', 'First')
        repository.git('push', '-q', '-u', 'origin', 'main')

        session = new RepositorySession(
            createMemoryAppDataStore(),
            createMemorySettingsStore({ gitSource: 'installed' })
        )
        await session.checkGit()
        await session.open(repository.path)
    })

    afterEach(() => {
        repository.remove()
        origin.remove()
        backup.remove()
    })

    it("doesn't change the URL when the rename before it fails", async () => {
        const records = await session.editRemote('backup', 'origin', 'https://example.com/new.git')

        expect(records).toHaveLength(1)
        expect(records[0]).toMatchObject({ typedCommand: 'git remote rename backup origin' })
        expect(records[0].exitCode).not.toBe(0)
        expect(repository.git('config', 'remote.backup.url').trim()).toBe(backup.path)
    })

    it('reads which tags the remote has after fetching from the remote tags are pushed to', async () => {
        repository.git('tag', 'v1')
        repository.git('push', '-q', 'origin', 'v1')

        expect(await session.fetchRemote('origin')).toMatchObject({
            exitCode: 0,
            typedCommand: 'git fetch origin'
        })
        expect((await session.readTags()).find((tag) => tag.name === 'v1')?.isOnRemote).toBe(true)
    })

    it("doesn't read the remote's tags after fetching from another remote", async () => {
        repository.git('tag', 'v1')

        expect(await session.fetchRemote('backup')).toMatchObject({ exitCode: 0 })
        expect((await session.readTags()).find((tag) => tag.name === 'v1')?.isOnRemote).toBeNull()
    })
})
