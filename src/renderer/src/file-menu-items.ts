import { ignoreLinesOf } from '../../shared/gitignore-lines'
import { isOpenableFile } from '../../shared/openable-files'
import type { FileChange } from '../../shared/repository-types'
import { copyText } from './clipboard'
import type { RowMenuItem } from './components/RowMenu'
import { errorMessage } from './error-message'
import { openFileVersionPreview } from './file-action-previews'
import { raiseNotification } from './notifications/raise-notification'
import { showToast } from './toast'

const RUN_RISK_NOTE = 'Shows this file in its folder, because opening it could run it.'

function reportFailure(action: Promise<unknown>): void {
    action.catch((error: unknown) => raiseNotification('error', errorMessage(error)))
}

/** Opens the file in its usual app, or shows it in its folder when opening it could run it. */
export function openFileItem(path: string, isInWorkingTree = true): RowMenuItem {
    return {
        label: 'Open',
        preview: null,
        disabled: !isInWorkingTree,
        ...(isOpenableFile(path) ? {} : { tooltip: RUN_RISK_NOTE }),
        onSelect: () => reportFailure(window.api.openFile(path))
    }
}

// Open, Show in folder and the Copy items. `isInWorkingTree` greys out the first two.
function workingTreeItems(path: string, isInWorkingTree: boolean): RowMenuItem[] {
    return [
        { ...openFileItem(path, isInWorkingTree), startsGroup: true },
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
            onSelect: () => copyText(path)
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
export function historyFileMenuItems(
    commitHash: string,
    change: FileChange,
    isInWorkingTree: boolean
): RowMenuItem[] {
    // A commit that deletes the file no longer has it, so its parent's version opens.
    const fromParent = change.status === 'D'
    return [
        {
            label: 'Open this version',
            preview: openFileVersionPreview(commitHash, change.path, fromParent),
            ...(isOpenableFile(change.path)
                ? {}
                : { tooltip: 'Shows the copy in its folder, because opening it could run it.' }),
            onSelect: () => reportFailure(window.api.openFileVersion(commitHash, change.path, fromParent))
        },
        ...workingTreeItems(change.path, isInWorkingTree)
    ]
}
