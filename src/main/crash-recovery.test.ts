import { app, dialog } from 'electron'
import { EventEmitter } from 'node:events'
import { expect, it, vi } from 'vitest'
import { recoverFromCrashes } from './crash-recovery'
import { createNotifications } from './notifications'

const window = vi.hoisted(() => ({ webContents: { id: 7, reload: vi.fn() }, close: vi.fn() }))

vi.mock('electron', async () => {
    const { EventEmitter } = await import('node:events')
    return {
        app: Object.assign(new EventEmitter(), { quit: vi.fn() }),
        BrowserWindow: { fromWebContents: () => window },
        dialog: { showMessageBox: vi.fn() }
    }
})
vi.mock('./main-window', () => ({ setDialogOpen: vi.fn() }))

it('reloads a window after a crash, and asks before reloading it again within a minute', async () => {
    vi.useFakeTimers()
    const notifications = createNotifications(() => {})
    recoverFromCrashes(notifications)
    const { webContents } = window
    const stop = (reason: string): boolean =>
        (app as unknown as EventEmitter).emit('render-process-gone', {}, webContents, { reason })
    const answer = (response: number): void => {
        vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response, checkboxChecked: false })
    }

    stop('clean-exit')
    expect(webContents.reload).not.toHaveBeenCalled()

    stop('crashed')
    expect(webContents.reload).toHaveBeenCalledTimes(1)
    expect(notifications.list(7)).toMatchObject([{ severity: 'warning', action: 'open-logs' }])
    expect(notifications.list(8)).toEqual([])

    answer(0)
    await vi.advanceTimersByTimeAsync(59_000)
    stop('crashed')
    await vi.advanceTimersByTimeAsync(0)
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(1)
    expect(webContents.reload).toHaveBeenCalledTimes(2)

    answer(1)
    stop('crashed')
    await vi.advanceTimersByTimeAsync(0)
    expect(window.close).toHaveBeenCalledOnce()
    expect(app.quit).not.toHaveBeenCalled()
    expect(webContents.reload).toHaveBeenCalledTimes(2)

    notifications.dismissBanner(notifications.list(7)[0].id)
    await vi.advanceTimersByTimeAsync(60_000)
    stop('crashed')
    expect(webContents.reload).toHaveBeenCalledTimes(3)
    expect(dialog.showMessageBox).toHaveBeenCalledTimes(2)
    expect(notifications.list(7)).toMatchObject([{ isBannerDismissed: false }])
    vi.useRealTimers()
})
