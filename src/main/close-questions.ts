import { dialog, type BrowserWindow } from 'electron'
import { DISCARD_REBASE_QUESTION, DISCARD_REMAINING_QUESTION, type ChangedList } from '../shared/rebase-list'

// What is asked before a window closes and loses something.

const windowsWithChangedList = new WeakMap<BrowserWindow, ChangedList>()

export function setRebaseListChanged(window: BrowserWindow, changedList: ChangedList | null): void {
    if (changedList === null) windowsWithChangedList.delete(window)
    else windowsWithChangedList.set(window, changedList)
}

export function hasCloseQuestion(
    window: BrowserWindow,
    isCloning: boolean,
    isRunningCommand = false
): boolean {
    return isCloning || isRunningCommand || windowsWithChangedList.has(window)
}

async function confirmWarning(
    window: BrowserWindow,
    message: string,
    detail: string,
    buttons: [confirm: string, keep: string]
): Promise<boolean> {
    const { response } = await dialog.showMessageBox(window, {
        type: 'warning',
        message,
        detail,
        buttons,
        defaultId: 1,
        cancelId: 1,
        // Windows would otherwise show these as command links.
        noLink: true
    })
    return response === 0
}

/** Asks each question that applies to the window. Resolves true when the window may close. */
export async function askBeforeClosing(
    window: BrowserWindow,
    isCloning: boolean,
    isRunningCommand = false,
    isRebaseCommand = false
): Promise<boolean> {
    if (!hasCloseQuestion(window, isCloning, isRunningCommand)) return true
    // A question on a minimized window can't be seen.
    if (window.isMinimized()) window.restore()
    window.focus()
    if (
        isCloning &&
        !(await confirmWarning(
            window,
            'A clone is still running',
            'Closing this window cancels the clone and removes the folder it was cloning into.',
            ['Cancel clone and close', 'Keep window open']
        ))
    ) {
        return false
    }
    if (
        isRunningCommand &&
        !(await confirmWarning(
            window,
            'A command is still running',
            `Closing this window stops the command.${isRebaseCommand ? ' The rebase stops there.' : ''}`,
            ['Stop command and close', 'Keep window open']
        ))
    ) {
        return false
    }
    const changedList = windowsWithChangedList.get(window)
    if (changedList === undefined) return true
    const { title, detail } = changedList === 'rebase' ? DISCARD_REBASE_QUESTION : DISCARD_REMAINING_QUESTION
    return confirmWarning(window, title, detail, ['Discard', 'Keep editing'])
}
