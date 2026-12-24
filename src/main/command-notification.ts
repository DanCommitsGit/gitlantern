import type { BrowserWindow } from 'electron'
import type { CommandOutput } from '../shared/rebase-command'
import { showNotification } from './background-push/push-notifications'

const TITLE_COMMAND_LENGTH = 40

/** Says that a rebase's commands ended, unless the window is focused or the person stopped the command. */
export function notifyCommandEnd(
    window: BrowserWindow,
    repositoryName: string,
    command: CommandOutput
): void {
    const { exitCode, wasStopped } = command
    if (window.isDestroyed() || window.isFocused() || wasStopped || exitCode === null) return
    const shown =
        command.command.length <= TITLE_COMMAND_LENGTH
            ? command.command
            : `${command.command.slice(0, TITLE_COMMAND_LENGTH)}…`
    showNotification(`${shown} ${exitCode === 0 ? 'finished' : 'failed'}`, repositoryName, {
        onClick: () => {
            if (window.isDestroyed()) return
            if (window.isMinimized()) window.restore()
            window.show()
            window.focus()
        },
        onFailed: () => {}
    })
}
