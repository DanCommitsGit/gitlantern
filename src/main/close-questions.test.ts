import { dialog, type BrowserWindow } from 'electron'
import { beforeEach, expect, it, vi } from 'vitest'
import { askBeforeClosing, hasCloseQuestion, setRebaseListChanged } from './close-questions'

vi.mock('electron', () => ({ dialog: { showMessageBox: vi.fn() } }))

const DISCARD = 'Discard this rebase?'
const CLONE = 'A clone is still running'

function createWindow(isMinimized = false): BrowserWindow {
    return { isMinimized: () => isMinimized, restore: vi.fn(), focus: vi.fn() } as unknown as BrowserWindow
}

function answer(...responses: number[]): void {
    for (const response of responses) {
        vi.mocked(dialog.showMessageBox).mockResolvedValueOnce({ response, checkboxChecked: false })
    }
}

function asked(): (string | undefined)[] {
    return vi
        .mocked(dialog.showMessageBox)
        .mock.calls.map((call) => (call as unknown[])[1])
        .map((options) => (options as Electron.MessageBoxOptions).message)
}

beforeEach(() => {
    vi.mocked(dialog.showMessageBox).mockReset()
})

it('asks nothing for a window with no changed list or clone', async () => {
    const window = createWindow()
    setRebaseListChanged(window, 'rebase')
    setRebaseListChanged(window, null)

    expect(hasCloseQuestion(window, false)).toBe(false)
    expect(await askBeforeClosing(window, false)).toBe(true)
    expect(asked()).toEqual([])
})

it('lets a window with a changed list close only on Discard', async () => {
    const window = createWindow(true)
    setRebaseListChanged(window, 'rebase')

    answer(1, 0)
    expect(await askBeforeClosing(window, false)).toBe(false)
    expect(await askBeforeClosing(window, false)).toBe(true)
    expect(asked()).toEqual([DISCARD, DISCARD])
    expect(window.restore).toHaveBeenCalled()
})

it('asks about a clone before the list, and stops when the window is to stay', async () => {
    const window = createWindow()
    setRebaseListChanged(window, 'rebase')

    answer(1)
    expect(await askBeforeClosing(window, true)).toBe(false)
    expect(asked()).toEqual([CLONE])

    answer(0, 0)
    expect(await askBeforeClosing(window, true)).toBe(true)
    expect(asked()).toEqual([CLONE, CLONE, DISCARD])
})

it("asks about the remaining commits' list by its own name", async () => {
    const window = createWindow()
    setRebaseListChanged(window, 'remaining')

    answer(0)
    expect(await askBeforeClosing(window, false)).toBe(true)
    expect(asked()).toEqual(['Discard your changes to the remaining commits?'])
})

it('says where a rebase stops only when closing stops a rebase command', async () => {
    answer(1, 1)
    await askBeforeClosing(createWindow(), false, true)
    await askBeforeClosing(createWindow(), false, true, true)

    const details = vi
        .mocked(dialog.showMessageBox)
        .mock.calls.map((call) => ((call as unknown[])[1] as Electron.MessageBoxOptions).detail)
    expect(details).toEqual([
        'Closing this window stops the command.',
        'Closing this window stops the command. The rebase stops there.'
    ])
})
