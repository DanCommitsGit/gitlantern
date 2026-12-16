import { join, normalize } from 'node:path'
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createMemoryAppDataStore } from './app-data-store'
import { createTestRepository, isolateGitEnvironment, type TestRepository } from './git/test-repository'
import { RepositorySession, type AppDataStore, type GitInUse } from './repository-session'
import { createMemorySettingsStore } from './test-settings-store'
import { WindowSessions } from './window-sessions'

describe('WindowSessions', () => {
    let repositories: TestRepository[]
    let store: AppDataStore
    let gitInUse: GitInUse
    let windows: WindowSessions<RepositorySession>
    let shownWindows: number[]

    beforeAll(() => {
        isolateGitEnvironment()
    })

    beforeEach(() => {
        repositories = [createTestRepository(), createTestRepository()]
        store = createMemoryAppDataStore()
        gitInUse = { git: null }
        windows = new WindowSessions(store)
        shownWindows = []
    })

    afterEach(() => {
        for (const repository of repositories) repository.remove()
    })

    async function addWindow(
        windowId: number,
        startupRepository: string | null = null
    ): Promise<RepositorySession> {
        const session = new RepositorySession(
            store,
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            undefined,
            gitInUse,
            windows.linkFor(windowId, (shownWindowId) => shownWindows.push(shownWindowId))
        )
        windows.add(windowId, session, startupRepository)
        await session.checkGit()
        return session
    }

    const pathOf = (index: number): string => normalize(repositories[index].path)

    it('finds the session of the window that sent a message', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)

        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        expect(windows.get(1).openRepositoryPath()).toBe(pathOf(0))
        expect(windows.get(2).openRepositoryPath()).toBe(pathOf(1))
        expect(() => windows.get(3)).toThrow('This window has no repository session')
    })

    it('saves the repository open in each window', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await addWindow(3)

        await first.open(repositories[0].path)
        await second.open(repositories[1].path)
        expect(store.get('openRepositories')).toEqual([pathOf(0), pathOf(1)])

        first.close()
        expect(store.get('openRepositories')).toEqual([pathOf(1)])
    })

    it('drops a window from the saved list when it closes while others stay open', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        windows.remove(1)
        await first.dispose()

        expect(store.get('openRepositories')).toEqual([pathOf(1)])
    })

    it('keeps the last window in the saved list when it closes', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        windows.remove(1)
        await first.dispose()
        windows.remove(2)
        await second.dispose()

        expect(store.get('openRepositories')).toEqual([pathOf(1)])
    })

    it('keeps every window in the saved list when the app quits', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        windows.startQuitting()
        windows.remove(1)
        await first.dispose()
        windows.remove(2)
        await second.dispose()

        expect(store.get('openRepositories')).toEqual([pathOf(0), pathOf(1)])
    })

    it('drops a window that stays hidden after it was closed from the saved list, until it is shown again', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        windows.markClosed(1)
        expect(store.get('openRepositories')).toEqual([pathOf(1)])

        windows.markReopened(1)
        expect(store.get('openRepositories')).toEqual([pathOf(0), pathOf(1)])
    })

    it('keeps the last window on screen in the saved list when a hidden one closes after it', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        windows.markClosed(1)
        windows.remove(2)
        await second.dispose()
        windows.remove(1)
        await first.dispose()

        expect(store.get('openRepositories')).toEqual([pathOf(1)])
    })

    it('forgets a repository that cannot be opened again', async () => {
        const first = await addWindow(1)
        await first.open(repositories[0].path)
        repositories[0].remove()

        await first.open(repositories[0].path).catch(() => undefined)

        expect(store.get('openRepositories')).toEqual([])
    })

    it('gives each window its startup repository once, and the open one after a reload', async () => {
        const first = await addWindow(1, pathOf(0))
        await addWindow(2)

        expect(windows.takeStartupRepository(1)).toBe(pathOf(0))
        expect(windows.takeStartupRepository(1)).toBeNull()
        expect(windows.takeStartupRepository(2)).toBeNull()

        await first.open(repositories[1].path)
        expect(windows.takeStartupRepository(1)).toBe(pathOf(1))
    })

    it('brings forward the window that already shows a repository instead of opening it again', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)

        const result = await second.open(repositories[0].path)

        expect(result).toEqual({ kind: 'shown-in-other-window' })
        expect(shownWindows).toEqual([1])
        expect(second.openRepositoryPath()).toBeNull()
    })

    it('keeps its own repository open when another window comes forward instead', async () => {
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)
        await second.open(repositories[1].path)

        const result = await second.open(repositories[0].path)

        expect(result).toEqual({ kind: 'shown-in-other-window' })
        expect(second.openRepositoryPath()).toBe(pathOf(1))
    })

    it('matches a repository opened from one of its folders', async () => {
        repositories[0].writeFile('folder/a.txt', 'a\n')
        const first = await addWindow(1)
        const second = await addWindow(2)
        await first.open(repositories[0].path)

        const result = await second.open(join(repositories[0].path, 'folder'))

        expect(result).toEqual({ kind: 'shown-in-other-window' })
        expect(shownWindows).toEqual([1])
    })

    it('reopens a repository in the window that already has it open', async () => {
        const first = await addWindow(1)
        await first.open(repositories[0].path)

        const result = await first.open(repositories[0].path)

        expect(result).toMatchObject({ kind: 'opened', repository: { path: pathOf(0) } })
        expect(shownWindows).toEqual([])
    })

    it('brings forward the other window when a repository is trusted after that window opened it', async () => {
        repositories[0].git('config', 'core.sshCommand', 'ssh -i key')
        const first = await addWindow(1)
        const second = await addWindow(2)

        expect(await first.open(repositories[0].path)).toMatchObject({ kind: 'needs-trust' })
        expect(await second.open(repositories[0].path)).toMatchObject({ kind: 'needs-trust' })
        await second.trustPending()

        expect(await first.trustPending()).toEqual({ kind: 'shown-in-other-window' })
        expect(shownWindows).toEqual([2])
    })

    it('shares one git between windows', async () => {
        await addWindow(1)
        const second = new RepositorySession(
            store,
            createMemorySettingsStore({ gitSource: 'installed' }),
            undefined,
            undefined,
            gitInUse
        )

        const result = await second.open(repositories[0].path)

        expect(result).toMatchObject({ kind: 'opened' })
    })
})
