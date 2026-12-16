import { describe, expect, it, vi } from 'vitest'
import type { CommandRecord } from '../../shared/command-record'
import { DEFAULT_SETTINGS, type Settings } from '../../shared/settings'
import { createMemoryAppDataStore } from '../app-data-store'
import type { AppDataStore } from '../repository-session'
import { createMemorySettingsStore } from '../test-settings-store'
import { createBackgroundPushes, type BackgroundPushes } from './background-pushes'
import { pushAlertFor } from './push-alert'

vi.mock('electron', () => ({ app: {} }))
vi.mock('../log', () => ({ logError: () => {} }))

const WINDOW_ID = 7
const REPOSITORY_PATH = '/work/site'
const target = (): Promise<{ repositoryPath: string; subject: string; remote: string }> =>
    Promise.resolve({ repositoryPath: REPOSITORY_PATH, subject: 'main', remote: 'origin' })

function record(exitCode: number, output = ''): CommandRecord {
    return {
        typedCommand: 'git push',
        ranCommand: 'git push',
        exactCommand: 'git push',
        differsFromTyped: false,
        exitCode,
        output,
        finishedAt: 0
    }
}

type MockFunction = ReturnType<typeof vi.fn>

interface TestSetUp {
    pushes: BackgroundPushes
    /** Runs a push that ends with `result`. */
    push(result: CommandRecord): Promise<CommandRecord[]>
    store: AppDataStore
    showPopup: MockFunction
    showNotification: MockFunction
    showWindow: MockFunction
    destroyWindow: MockFunction
    openFolder: MockFunction
    onAllFinished: MockFunction
}

function setUp(settings: Partial<Settings> = {}, platform = 'win32'): TestSetUp {
    const store = createMemoryAppDataStore()
    const settingsStore = createMemorySettingsStore()
    for (const [key, value] of Object.entries(settings)) settingsStore.set(key as keyof Settings, value)
    const dependencies = {
        store,
        settingsStore,
        platform,
        showPopup: vi.fn(),
        showNotification: vi.fn(),
        showWindow: vi.fn(),
        destroyWindow: vi.fn(),
        openFolder: vi.fn(() => Promise.resolve()),
        onAllFinished: vi.fn()
    }
    const pushes = createBackgroundPushes(dependencies)
    const push = (result: CommandRecord): Promise<CommandRecord[]> =>
        pushes.tracker.run(WINDOW_ID, target, () => Promise.resolve([result]))
    return { ...dependencies, pushes, push }
}

describe('pushAlertFor', () => {
    it('follows the setting for the outcome', () => {
        expect(pushAlertFor(false, DEFAULT_SETTINGS, 'win32')).toBe('notification')
        expect(pushAlertFor(true, DEFAULT_SETTINGS, 'linux')).toBe('popup')
    })

    it('always uses a popup on macOS', () => {
        const settings = { pushSuccessAlert: 'nothing', pushFailureAlert: 'notification' } as const
        expect(pushAlertFor(false, settings, 'darwin')).toBe('popup')
        expect(pushAlertFor(true, settings, 'darwin')).toBe('popup')
    })
})

describe('a push that ends', () => {
    it('says nothing while the window is on screen', async () => {
        const { push, showPopup, showNotification, destroyWindow } = setUp()
        await push(record(1, 'rejected'))
        expect(showPopup).not.toHaveBeenCalled()
        expect(showNotification).not.toHaveBeenCalled()
        expect(destroyWindow).not.toHaveBeenCalled()
    })

    it('says nothing for a window that was closed and shown again', async () => {
        const { pushes, push, showPopup, destroyWindow } = setUp()
        pushes.markHidden(WINDOW_ID)
        pushes.markShown(WINDOW_ID)
        await push(record(1, 'rejected'))
        expect(showPopup).not.toHaveBeenCalled()
        expect(destroyWindow).not.toHaveBeenCalled()
    })

    it('opens a failure popup before closing the hidden window, and saves the failure', async () => {
        const { pushes, push, store, showPopup, destroyWindow } = setUp()
        pushes.markHidden(WINDOW_ID)
        await push(record(1, 'rejected'))
        expect(showPopup).toHaveBeenCalledWith(
            { title: "Couldn't push main to origin", repositoryName: 'site', failure: 'rejected' },
            expect.any(Function)
        )
        expect(showPopup.mock.invocationCallOrder[0]).toBeLessThan(destroyWindow.mock.invocationCallOrder[0])
        expect(store.get('pushFailures')).toEqual({
            [REPOSITORY_PATH]: "Couldn't push main to origin\nrejected"
        })
    })

    it('counts an error thrown by the push as a failure', async () => {
        const { pushes, showPopup } = setUp()
        pushes.markHidden(WINDOW_ID)
        await expect(
            pushes.tracker.run(WINDOW_ID, target, () => Promise.reject(new Error('git took too long')))
        ).rejects.toThrow('git took too long')
        expect(showPopup.mock.calls[0][0].failure).toBe('git took too long')
    })

    it('forgets a saved failure once a push works', async () => {
        const { pushes, push, store } = setUp()
        pushes.markHidden(WINDOW_ID)
        await push(record(1, 'rejected'))
        await push(record(0))
        expect(store.get('pushFailures')).toEqual({})
    })

    it('closes the window straight away with Nothing', async () => {
        const { pushes, push, showPopup, showNotification, destroyWindow } = setUp({
            pushSuccessAlert: 'nothing'
        })
        pushes.markHidden(WINDOW_ID)
        await push(record(0))
        expect(showPopup).not.toHaveBeenCalled()
        expect(showNotification).not.toHaveBeenCalled()
        expect(destroyWindow).toHaveBeenCalledWith(WINDOW_ID)
    })

    it('keeps the hidden window until the notification is done', async () => {
        const { pushes, push, showNotification, destroyWindow } = setUp()
        pushes.markHidden(WINDOW_ID)
        await push(record(0))
        expect(showNotification).toHaveBeenCalledWith('Pushed main to origin', 'site', expect.any(Object))
        expect(destroyWindow).not.toHaveBeenCalled()
        showNotification.mock.calls[0][2].onDone()
        expect(destroyWindow).toHaveBeenCalledWith(WINDOW_ID)
    })

    it('shows the hidden window when the notification is clicked, and the repository once the window is gone', async () => {
        const { pushes, push, showNotification, showWindow, openFolder } = setUp()
        pushes.markHidden(WINDOW_ID)
        await push(record(0))
        const handlers = showNotification.mock.calls[0][2]
        handlers.onClick()
        expect(showWindow).toHaveBeenCalledWith(WINDOW_ID)
        handlers.onDone()
        handlers.onClick()
        expect(openFolder).toHaveBeenCalledWith(REPOSITORY_PATH)
    })

    it('falls back to the popup when a failure notification cannot be shown', async () => {
        const { pushes, push, showPopup, showNotification } = setUp({ pushFailureAlert: 'notification' })
        pushes.markHidden(WINDOW_ID)
        await push(record(1, 'rejected'))
        expect(showPopup).not.toHaveBeenCalled()
        showNotification.mock.calls[0][2].onFailed()
        expect(showPopup).toHaveBeenCalledTimes(1)
    })

    it('keeps the window of a push that just failed while a quit closes the other hidden windows', async () => {
        const { pushes, push, showPopup, showNotification, destroyWindow } = setUp({
            pushFailureAlert: 'notification'
        })
        const otherWindowId = 8
        pushes.markHidden(WINDOW_ID)
        pushes.markHidden(otherWindowId)
        await push(record(1, 'rejected'))

        pushes.closeIdleWindows()
        expect(destroyWindow.mock.calls).toEqual([[otherWindowId]])

        showNotification.mock.calls[0][2].onFailed()
        expect(showPopup).toHaveBeenCalledTimes(1)
        expect(destroyWindow.mock.calls).toEqual([[otherWindowId], [WINDOW_ID]])
    })

    it('waits for the last of two overlapping pushes, and reports the one that failed', async () => {
        const { pushes, push, showPopup, onAllFinished } = setUp()
        pushes.markHidden(WINDOW_ID)
        let finishSlowPush = (): void => {}
        const slowPush = pushes.tracker.run(
            WINDOW_ID,
            target,
            () =>
                new Promise((resolve) => {
                    finishSlowPush = () => resolve([record(0)])
                })
        )
        await push(record(1, 'rejected'))
        expect(showPopup).not.toHaveBeenCalled()
        expect(onAllFinished).not.toHaveBeenCalled()
        finishSlowPush()
        await slowPush
        expect(showPopup.mock.calls[0][0].failure).toBe('rejected')
        expect(onAllFinished).toHaveBeenCalledTimes(1)
    })

    it('judges a pull and push by the last command that ran', async () => {
        const { pushes, showPopup } = setUp()
        pushes.markHidden(WINDOW_ID)
        await pushes.tracker.run(WINDOW_ID, target, () => Promise.resolve([record(1, 'conflict in a.txt')]))
        expect(showPopup.mock.calls[0][0].failure).toBe('conflict in a.txt')
    })
})
