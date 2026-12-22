import { mkdir, mkdtemp, readFile, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DEFAULT_SETTINGS } from '../shared/settings'
import { logError, logInfo, logWarning } from './log'
import { readSettings, saveSetting } from './settings'
import { createSettingsStore } from './settings-store'
import { MAX_STORED_DATA_LENGTH } from './stored-data'
import { readBackups } from './test-backups'

vi.mock('./log', () => ({ logError: vi.fn(), logInfo: vi.fn(), logWarning: vi.fn() }))

// What settings.json holds when every setting has its default.
const SAVED_DEFAULTS = { ...DEFAULT_SETTINGS, formatVersion: 1 }

let folder: string
let settingsFile: string

beforeEach(async () => {
    folder = await realpath(await mkdtemp(join(tmpdir(), 'gitlantern-settings-')))
    settingsFile = join(folder, 'settings.json')
})

afterEach(async () => {
    vi.mocked(logError).mockClear()
    vi.mocked(logInfo).mockClear()
    vi.mocked(logWarning).mockClear()
    await rm(folder, { recursive: true, force: true, maxRetries: 5 })
})

describe('createSettingsStore', () => {
    it('reads a saved file', async () => {
        await writeFile(settingsFile, JSON.stringify({ commandCard: true }))

        expect(readSettings(createSettingsStore(folder))).toEqual({
            ...DEFAULT_SETTINGS,
            commandCard: true
        })
    })

    it.each([
        ['commandCard', 'yes'],
        ['fileListStyle', 'grid'],
        ['diffViewMode', 'columns'],
        ['ignoreWhitespace', 'yes'],
        ['showWholeFile', 1],
        ['wrapDiffLines', 'yes']
    ])('resets a %s of the wrong type', async (key, value) => {
        await writeFile(settingsFile, JSON.stringify({ [key]: value }))

        expect(readSettings(createSettingsStore(folder))).toEqual(DEFAULT_SETTINGS)
        expect(JSON.parse(await readFile(settingsFile, 'utf8'))).toEqual(SAVED_DEFAULTS)
    })

    it.each([
        ['fileList', 'fileListStyle', 'checkboxes'],
        ['branchList', 'branchListStyle', 'grouped']
    ])('reads %s, the old name of %s', async (previousKey, key, value) => {
        await writeFile(settingsFile, JSON.stringify({ [previousKey]: value }))

        expect(readSettings(createSettingsStore(folder))).toEqual({ ...DEFAULT_SETTINGS, [key]: value })
        expect(logInfo).toHaveBeenCalledExactlyOnceWith(`Updated ${settingsFile} from format 0 to 1`)
        expect(JSON.parse(await readFile(settingsFile, 'utf8'))).toEqual({
            ...SAVED_DEFAULTS,
            [key]: value
        })
    })

    it('reads a file that holds the removed pull and fast-forward settings without repairing it', async () => {
        const contents = JSON.stringify({
            ...SAVED_DEFAULTS,
            commandCard: true,
            pullBehavior: 'rebase',
            fastForwardMerges: false
        })
        await writeFile(settingsFile, contents)

        expect(readSettings(createSettingsStore(folder))).toMatchObject({ commandCard: true })
        expect(await readFile(settingsFile, 'utf8')).toBe(contents)
        expect(await readBackups(folder, 'settings.json')).toEqual([])
        expect(logWarning).not.toHaveBeenCalled()
        expect(logError).not.toHaveBeenCalled()
    })

    it('starts a new file at the current format', async () => {
        readSettings(createSettingsStore(folder))

        expect(JSON.parse(await readFile(settingsFile, 'utf8'))).toEqual(SAVED_DEFAULTS)
        expect(logInfo).not.toHaveBeenCalled()
    })

    it('keeps a key it does not know', async () => {
        await writeFile(settingsFile, JSON.stringify({ commandCard: true, newerSetting: 'on' }))

        expect(readSettings(createSettingsStore(folder))).toEqual({
            ...DEFAULT_SETTINGS,
            commandCard: true
        })
        expect(JSON.parse(await readFile(settingsFile, 'utf8'))).toEqual({
            ...SAVED_DEFAULTS,
            commandCard: true,
            newerSetting: 'on'
        })
    })

    it.each([
        ['not JSON', '{ commandCard: tru'],
        ['too large', JSON.stringify({ commandCard: true, pasted: 'x'.repeat(MAX_STORED_DATA_LENGTH) })]
    ])('backs up a file that is %s, then resets it', async (_description, contents) => {
        await writeFile(settingsFile, contents)

        expect(readSettings(createSettingsStore(folder))).toEqual(DEFAULT_SETTINGS)
        expect(JSON.parse(await readFile(settingsFile, 'utf8'))).toEqual(SAVED_DEFAULTS)
        expect(await readBackups(folder, 'settings.json')).toEqual([contents])
        expect(logError).toHaveBeenCalledOnce()
    })

    it('backs up a file that breaks while the app is running', async () => {
        await writeFile(settingsFile, JSON.stringify({ commandCard: true }))
        const store = createSettingsStore(folder)
        await writeFile(settingsFile, '{ commandCard: tru')

        expect(readSettings(store)).toEqual(DEFAULT_SETTINGS)
        expect(await readBackups(folder, 'settings.json')).toEqual(['{ commandCard: tru'])
    })

    it('keeps every backup when the file breaks again', async () => {
        await writeFile(settingsFile, '{ commandCard: tru')
        const store = createSettingsStore(folder)
        // Backup names hold the time to the millisecond.
        await new Promise((resolve) => setTimeout(resolve, 5))
        await writeFile(settingsFile, '{ theme: dar')

        expect(readSettings(store)).toEqual(DEFAULT_SETTINGS)
        expect(await readBackups(folder, 'settings.json')).toEqual(['{ commandCard: tru', '{ theme: dar'])
    })

    it('logs an invalid value once, with the value that was stored', async () => {
        await writeFile(settingsFile, JSON.stringify({ fileListStyle: 'grid' }))
        const store = createSettingsStore(folder)
        readSettings(store)

        expect(logWarning).toHaveBeenCalledExactlyOnceWith(
            `${settingsFile} held an invalid fileListStyle, so it was repaired. The stored value was "grid"`
        )
    })

    it('uses the defaults and refuses changes when the file cannot be opened', async () => {
        await mkdir(settingsFile)

        const onUnavailable = vi.fn()

        const store = createSettingsStore(folder, onUnavailable)

        expect(readSettings(store)).toEqual(DEFAULT_SETTINGS)
        expect(() => saveSetting(store, 'commandCard', true)).toThrow()
        expect(logError).toHaveBeenCalledOnce()
        expect(onUnavailable).toHaveBeenCalledOnce()
    })

    it('does not report a file that opens', async () => {
        await writeFile(settingsFile, JSON.stringify({ commandCard: true }))
        const onUnavailable = vi.fn()

        createSettingsStore(folder, onUnavailable)

        expect(onUnavailable).not.toHaveBeenCalled()
    })
})
