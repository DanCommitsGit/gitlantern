import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import {
    createBareRemote,
    createTestRepository,
    isolateGitEnvironment,
    type TestRepository
} from './git/test-repository'
import { tagsWithRemoteState } from '../shared/remote-choice'
import { RepositorySession } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'

describe('tags in a repository session', () => {
    let remote: ReturnType<typeof createBareRemote>
    let repository: TestRepository
    let session: RepositorySession
    let commitHash: string

    async function isOnRemote(tagName: string): Promise<boolean | null | undefined> {
        const tags = tagsWithRemoteState(await session.readTags(), await session.readStatus())
        return tags.find((tag) => tag.name === tagName)?.isOnRemote
    }

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(async () => {
        remote = createBareRemote()
        repository = createTestRepository()
        repository.git('remote', 'add', 'origin', remote.path)
        repository.git('commit', '-q', '--allow-empty', '-m', 'First')
        repository.git('push', '-q', '-u', 'origin', 'main')
        commitHash = repository.git('rev-parse', 'HEAD').trim()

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

    it("doesn't know which tags the remote has before a fetch or push", async () => {
        await session.createTag({ name: 'v1', commitHash, message: null })

        expect(await isOnRemote('v1')).toBeNull()
    })

    it('reports a local tag as not on the remote after a fetch', async () => {
        repository.git('tag', 'v1')

        await session.fetch()

        expect(await isOnRemote('v1')).toBe(false)
    })

    it('reports a tag as on the remote after pushing it', async () => {
        repository.git('tag', 'v1')

        const record = await session.pushTag('v1')

        expect(record.exitCode).toBe(0)
        expect(await isOnRemote('v1')).toBe(true)
    })

    it('keeps the tag here when deleting it on the remote fails', async () => {
        repository.git('tag', 'v1')
        repository.git('remote', 'set-url', 'origin', `${remote.path}-missing`)

        const records = await session.deleteTag('v1', true)

        expect(records).toHaveLength(1)
        expect(records[0].exitCode).not.toBe(0)
        expect((await session.readTags()).tags.map((tag) => tag.name)).toEqual(['v1'])
    })

    it('deletes the tag on the remote and here', async () => {
        repository.git('tag', 'v1')
        repository.git('push', '-q', 'origin', 'v1')

        const records = await session.deleteTag('v1', true)

        expect(records.map((record) => record.exitCode)).toEqual([0, 0])
        expect((await session.readTags()).tags).toEqual([])
        expect(repository.git('ls-remote', '--tags', 'origin').trim()).toBe('')
    })

    it('refuses a tag name git would refuse', async () => {
        await expect(session.createTag({ name: 'a..b', commitHash, message: null })).rejects.toThrow(
            "a..b isn't a valid tag name"
        )
    })
})
