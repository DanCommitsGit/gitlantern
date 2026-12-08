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

describe('branch actions in a repository session', () => {
    let remote: ReturnType<typeof createBareRemote>
    let repository: TestRepository
    let session: RepositorySession

    function tipOf(ref: string): string {
        return repository.git('rev-parse', ref).trim()
    }

    async function branchNames(): Promise<string[]> {
        return (await session.readBranches()).map((branch) => branch.name)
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
        repository.git('switch', '-q', '-c', 'fix')
        repository.git('commit', '-q', '--allow-empty', '-m', 'Fix')
        repository.git('switch', '-q', 'main')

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

    describe('createBranchFrom', () => {
        it('makes the branch at the start branch and stays on the current branch', async () => {
            const record = await session.createBranchFrom('fix-2', 'fix')

            expect(record).toMatchObject({ exitCode: 0, typedCommand: 'git branch fix-2 fix' })
            expect(tipOf('fix-2')).toBe(tipOf('fix'))
            expect((await session.readStatus()).branchName).toBe('main')
        })

        it('starts at the branch even when a tag has the same name', async () => {
            repository.git('tag', 'fix', 'main')

            await session.createBranchFrom('fix-2', 'fix')

            expect(tipOf('refs/heads/fix-2')).toBe(tipOf('refs/heads/fix'))
        })

        it('refuses a name git would refuse', async () => {
            await expect(session.createBranchFrom('a..b', 'fix')).rejects.toThrow(
                "a..b isn't a valid branch name"
            )
            expect(await branchNames()).toEqual(['fix', 'main'])
        })
    })

    describe('readRemoteBranchOf', () => {
        it('names the remote-tracking branch a branch follows', async () => {
            expect(await session.readRemoteBranchOf('main')).toBe('origin/main')
        })

        it('names the remote-tracking branch when its name differs from the branch', async () => {
            repository.git('push', '-q', '-u', 'origin', 'fix:other')

            expect(await session.readRemoteBranchOf('fix')).toBe('origin/other')
        })

        it('gives null for no upstream, a local upstream and a gone upstream', async () => {
            expect(await session.readRemoteBranchOf('fix')).toBeNull()

            repository.git('branch', '-q', '-u', 'main', 'fix')
            expect(await session.readRemoteBranchOf('fix')).toBeNull()

            repository.git('push', '-q', '-u', 'origin', 'fix')
            repository.git('push', '-q', '--delete', 'origin', 'fix')
            expect(await session.readRemoteBranchOf('fix')).toBeNull()
        })
    })

    describe('renameBranch', () => {
        it('renames the branch and keeps its upstream', async () => {
            const record = await session.renameBranch('main', 'trunk')

            expect(record).toMatchObject({ exitCode: 0, typedCommand: 'git branch -m main trunk' })
            expect(await branchNames()).toEqual(['fix', 'trunk'])
            expect((await session.readStatus()).branchName).toBe('trunk')
            expect(await session.readRemoteBranchOf('trunk')).toBe('origin/main')
        })

        it('refuses a name git would refuse', async () => {
            await expect(session.renameBranch('fix', 'a..b')).rejects.toThrow(
                "a..b isn't a valid branch name"
            )
            expect(await branchNames()).toEqual(['fix', 'main'])
        })
    })
})
