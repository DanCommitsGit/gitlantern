import { existsSync } from 'node:fs'
import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createAppDataStore } from './app-data-store'
import { logError, logWarning } from './log'
import { readBackups } from './test-backups'

vi.mock('./log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarning: vi.fn() }))

let folder: string
let stateFile: string

beforeEach(async () => {
    folder = await realpath(await mkdtemp(join(tmpdir(), 'gitlantern-state-')))
    stateFile = join(folder, 'state.json')
})

afterEach(async () => {
    vi.mocked(logError).mockClear()
    vi.mocked(logWarning).mockClear()
    await rm(folder, { recursive: true, force: true, maxRetries: 5 })
})

describe('createAppDataStore', () => {
    it('reads a saved file', async () => {
        await writeFile(stateFile, JSON.stringify({ recentRepositories: ['C:\\work\\site.v2'] }))

        expect(createAppDataStore(folder).get('recentRepositories')).toEqual(['C:\\work\\site.v2'])
    })

    it('renames an old config.json to state.json', async () => {
        await writeFile(
            join(folder, 'config.json'),
            JSON.stringify({ recentRepositories: ['C:\\work\\site'] })
        )

        expect(createAppDataStore(folder).get('recentRepositories')).toEqual(['C:\\work\\site'])
        expect(existsSync(join(folder, 'config.json'))).toBe(false)
        expect(JSON.parse(await readFile(stateFile, 'utf8'))).toMatchObject({
            recentRepositories: ['C:\\work\\site']
        })
    })

    it('leaves config.json alone once state.json exists', async () => {
        await writeFile(join(folder, 'config.json'), JSON.stringify({ recentRepositories: ['C:\\old'] }))
        await writeFile(stateFile, JSON.stringify({ recentRepositories: ['C:\\work\\site'] }))

        expect(createAppDataStore(folder).get('recentRepositories')).toEqual(['C:\\work\\site'])
        expect(existsSync(join(folder, 'config.json'))).toBe(true)
    })

    it('backs up a file that is not JSON, then resets it', async () => {
        await writeFile(stateFile, '{ recentRepositories: [')

        expect(createAppDataStore(folder).get('recentRepositories')).toEqual([])
        expect(JSON.parse(await readFile(stateFile, 'utf8'))).toMatchObject({ recentRepositories: [] })
        expect(await readBackups(folder, 'state.json')).toEqual(['{ recentRepositories: ['])
    })

    it('keeps a key it does not know', async () => {
        await writeFile(
            stateFile,
            JSON.stringify({ recentRepositories: ['C:\\work\\site'], newerSetting: 'on' })
        )

        expect(createAppDataStore(folder).get('recentRepositories')).toEqual(['C:\\work\\site'])
        expect(JSON.parse(await readFile(stateFile, 'utf8'))).toMatchObject({ newerSetting: 'on' })
    })

    it('resets only the values that are wrong', async () => {
        await writeFile(
            stateFile,
            JSON.stringify({
                recentRepositories: ['C:\\work\\site', 42],
                trustedPrograms: { 'C:\\work\\site': 'fingerprint', 'C:\\work\\other': false },
                gitLocation: 7,
                openRepositories: ['C:\\work\\site', 7],
                collapsedBranchGroups: { 'C:\\work\\site': ['feature', 3], 'C:\\work\\other': 'fix' },
                collapsedTagLists: ['C:\\work\\site', null],
                collapsedStashLists: ['C:\\work\\site', 5],
                commitDrafts: {
                    'C:\\work\\site': { summary: 'Fix', description: '' },
                    'C:\\work\\other': { summary: 3 }
                },
                pushFailures: { 'C:\\work\\site': "Couldn't push main", 'C:\\work\\other': 4 },
                windowPlacements: {
                    'C:\\work\\site': { x: -8, y: 0, width: 1000, height: 700, isMaximized: true },
                    'C:\\work\\other': { x: 0, y: 0, width: 0, height: 700, isMaximized: false }
                },
                lastWindowPlacement: { x: 0, y: 0, width: 1000, height: 700 },
                logScopes: { 'C:\\work\\site': 'first-parent', 'C:\\work\\other': 'everything' }
            })
        )

        const store = createAppDataStore(folder)

        expect(store.get('recentRepositories')).toEqual(['C:\\work\\site'])
        expect(store.get('trustedPrograms')).toEqual({ 'C:\\work\\site': 'fingerprint' })
        expect(store.get('gitLocation')).toBeNull()
        expect(store.get('openRepositories')).toEqual(['C:\\work\\site'])
        expect(store.get('collapsedBranchGroups')).toEqual({ 'C:\\work\\site': ['feature'] })
        expect(store.get('collapsedTagLists')).toEqual(['C:\\work\\site'])
        expect(store.get('collapsedStashLists')).toEqual(['C:\\work\\site'])
        expect(store.get('commitDrafts')).toEqual({ 'C:\\work\\site': { summary: 'Fix', description: '' } })
        expect(store.get('pushFailures')).toEqual({ 'C:\\work\\site': "Couldn't push main" })
        expect(store.get('windowPlacements')).toEqual({
            'C:\\work\\site': { x: -8, y: 0, width: 1000, height: 700, isMaximized: true }
        })
        expect(store.get('lastWindowPlacement')).toBeNull()
        expect(store.get('logScopes')).toEqual({ 'C:\\work\\site': 'first-parent' })
    })

    it.each([
        ['C:\\work\\site', ['C:\\work\\site']],
        [null, []]
    ])(
        'reads a lastOpenRepository of %j as the open repositories %j',
        async (lastOpenRepository, openRepositories) => {
            await writeFile(stateFile, JSON.stringify({ lastOpenRepository }))

            expect(createAppDataStore(folder).get('openRepositories')).toEqual(openRepositories)
            const saved = JSON.parse(await readFile(stateFile, 'utf8'))
            expect(saved).toMatchObject({ formatVersion: 1, openRepositories })
            expect(saved).not.toHaveProperty('lastOpenRepository')
        }
    )

    it('keeps changes in memory once saving fails', async () => {
        await writeFile(stateFile, JSON.stringify({ recentRepositories: ['C:\\work\\site'] }))
        const onNotSaved = vi.fn()
        const store = createAppDataStore(folder, onNotSaved)
        await rm(stateFile)
        await mkdir(stateFile)

        expect(onNotSaved).not.toHaveBeenCalled()
        store.set('gitLocation', 'C:\\Git\\cmd\\git.exe')
        store.set('trustedPrograms', { 'C:\\work\\site': 'fingerprint' })

        expect(store.get('gitLocation')).toBe('C:\\Git\\cmd\\git.exe')
        expect(store.get('trustedPrograms')).toEqual({ 'C:\\work\\site': 'fingerprint' })
        expect(store.get('recentRepositories')).toEqual(['C:\\work\\site'])
        expect(logError).toHaveBeenCalledOnce()
        expect(onNotSaved).toHaveBeenCalledOnce()
    })

    it('keeps the last values it read once reading fails', async () => {
        await writeFile(stateFile, JSON.stringify({ recentRepositories: ['C:\\work\\site'] }))
        const onNotSaved = vi.fn()
        const store = createAppDataStore(folder, onNotSaved)
        await rm(stateFile)
        await mkdir(stateFile)

        expect(store.get('recentRepositories')).toEqual(['C:\\work\\site'])
        expect(logError).toHaveBeenCalledOnce()
        expect(onNotSaved).toHaveBeenCalledOnce()
    })

    it('keeps changes in memory when the file cannot be opened', async () => {
        await mkdir(stateFile)

        const onNotSaved = vi.fn()
        const store = createAppDataStore(folder, onNotSaved)
        store.set('gitLocation', 'C:\\Git\\cmd\\git.exe')

        expect(store.get('gitLocation')).toBe('C:\\Git\\cmd\\git.exe')
        expect(store.get('trustedPrograms')).toEqual({})
        expect(logError).toHaveBeenCalledOnce()
        expect(onNotSaved).toHaveBeenCalledOnce()
    })

    it('does not report a file that works', async () => {
        const onNotSaved = vi.fn()
        const store = createAppDataStore(folder, onNotSaved)

        store.set('gitLocation', 'C:\\Git\\cmd\\git.exe')

        expect(onNotSaved).not.toHaveBeenCalled()
    })
})
