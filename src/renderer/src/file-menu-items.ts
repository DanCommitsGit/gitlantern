import { ignoreLinesOf } from '../../shared/gitignore-lines'
import { isOpenableFile } from '../../shared/openable-files'
import type { FileChange } from '../../shared/repository-types'
import type { RowMenuItem } from './components/RowMenu'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'
import { showToast } from './toast'

function reportFailure(action: Promise<unknown>): void {
    action.catch((error: unknown) => raiseNotification('error', errorMessage(error)))
}

// Open, Show in folder and the Copy items. `isInWorkingTree` greys out the first two.
function workingTreeItems(path: string, isInWorkingTree: boolean): RowMenuItem[] {
    return [
        {
            label: 'Open',
            preview: null,
            disabled: !isInWorkingTree,
            startsGroup: true,
            ...(isOpenableFile(path)
                ? {}
                : {
                      tooltip: 'Shows this file in its folder, because opening it could run it.'
                  }),
            onSelect: () => reportFailure(window.api.openFile(path))
        },
        {
            label: 'Show in folder',
            preview: null,
            disabled: !isInWorkingTree,
            onSelect: () => reportFailure(window.api.showFileInFolder(path))
        },
        {
            label: 'Copy relative path',
            preview: null,
            startsGroup: true,
            onSelect: () => reportFailure(window.api.copyText(path).then(() => showToast(`Copied ${path}`)))
        },
        {
            label: 'Copy full path',
            preview: null,
            onSelect: () =>
                reportFailure(
                    window.api.copyFullPath(path).then((fullPath) => showToast(`Copied ${fullPath}`))
                )
        }
    ]
}

/** The right-click menu of a changed file in Changes. `onRestore` opens the Restore dialog; null leaves Restore… out. */
export function changesFileMenuItems(change: FileChange, onRestore: (() => void) | null): RowMenuItem[] {
    const gitItems: RowMenuItem[] = []
    if (onRestore !== null) gitItems.push({ label: 'Restore…', preview: null, onSelect: onRestore })
    if (change.status === '?') {
        gitItems.push({
            label: 'Add to .gitignore',
            preview: null,
            submenu: ignoreLinesOf(change.path).map(({ line, description }) => ({
                label: line,
                preview: null,
                isCode: true,
                tooltip: description,
                onSelect: () => reportFailure(window.api.addToGitignore(line))
            }))
        })
    }
    return [...gitItems, ...workingTreeItems(change.path, change.status !== 'D')]
}

/** The right-click menu of a file in a commit in History. */
export function historyFileMenuItems(change: FileChange, isInWorkingTree: boolean): RowMenuItem[] {
    return workingTreeItems(change.path, isInWorkingTree)
}
