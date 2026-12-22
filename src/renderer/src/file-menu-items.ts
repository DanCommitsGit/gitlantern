import {
    Copy,
    ExternalLink,
    EyeOff,
    FileClock,
    FileUser,
    FolderOpen,
    History,
    Minus,
    Plus,
    Undo2,
    type LucideIcon,
    Archive
} from 'lucide-react'
import { blameAction, fileLogAction } from '../../shared/git-actions'
import { countOf } from '../../shared/count-text'
import { ignoreLinesOf } from '../../shared/gitignore-lines'
import { isOpenableFile } from '../../shared/openable-files'
import type { FileChange } from '../../shared/repository-types'
import { copyText } from './clipboard'
import { previewAction } from './command-preview'
import type { PopupMenuItem } from './popup-menu-item'
import { errorMessage } from './error-message'
import { openFileVersionPreview } from './file-action-previews'
import type { FileHistoryRequest } from './file-history'
import { raiseNotification } from './notifications/raise-notification'
import { showToast } from './toast'

const RUN_RISK_NOTE = 'Shows this file in its folder, because opening it could run it.'

function reportFailure(action: Promise<unknown>): void {
    action.catch((error: unknown) => raiseNotification('error', errorMessage(error)))
}

/** Opens the file in its usual app, or shows it in its folder when opening it could run it. */
export function openFileItem(path: string, isInWorkingTree = true): PopupMenuItem {
    return {
        label: 'Open',
        icon: ExternalLink,
        preview: null,
        disabled: !isInWorkingTree,
        ...(isOpenableFile(path) ? {} : { tooltip: RUN_RISK_NOTE }),
        onSelect: () => reportFailure(window.api.openFile(path))
    }
}

export type OpenFileHistory = (request: FileHistoryRequest) => void

// Show history and Blame, which open the file's history in History. `commitHash` is the commit the menu is on, which
// starts selected. An untracked file greys them out.
function historyItems(
    path: string,
    commitHash: string | null,
    isUntracked: boolean,
    openFileHistory: OpenFileHistory
): PopupMenuItem[] {
    const untrackedNote = isUntracked ? { tooltip: "Git doesn't track this file yet." } : {}
    return [
        {
            label: 'Show history',
            icon: History,
            preview: previewAction(fileLogAction(path, null), 'Lists the commits that changed this file'),
            disabled: isUntracked,
            startsGroup: true,
            ...untrackedNote,
            onSelect: () => openFileHistory({ path, commitHash, view: 'diff' })
        },
        {
            label: 'Blame',
            icon: FileUser,
            preview: previewAction(
                blameAction(path, null, false),
                'Shows which commit last changed each line'
            ),
            disabled: isUntracked,
            ...untrackedNote,
            onSelect: () => openFileHistory({ path, commitHash, view: 'blame' })
        }
    ]
}

// Open, Show in folder and the Copy items. `isInWorkingTree` greys out the first two.
function workingTreeItems(path: string, isInWorkingTree: boolean): PopupMenuItem[] {
    return [
        { ...openFileItem(path, isInWorkingTree), startsGroup: true },
        {
            label: 'Show in folder',
            icon: FolderOpen,
            preview: null,
            disabled: !isInWorkingTree,
            onSelect: () => reportFailure(window.api.showFileInFolder(path))
        },
        {
            label: 'Copy relative path',
            icon: Copy,
            preview: null,
            startsGroup: true,
            onSelect: () => copyText(path)
        },
        {
            label: 'Copy full path',
            icon: Copy,
            preview: null,
            onSelect: () =>
                reportFailure(
                    window.api.copyFullPath(path).then((fullPath) => showToast(`Copied ${fullPath}`))
                )
        }
    ]
}

/** The right-click menu of a changed file in Changes. `onRestore` opens the Restore dialog; null leaves Restore… out. */
export function changesFileMenuItems(
    change: FileChange,
    onRestore: (() => void) | null,
    onStash: (() => void) | null,
    openFileHistory: OpenFileHistory
): PopupMenuItem[] {
    const gitItems: PopupMenuItem[] = []
    if (onStash !== null) gitItems.push({ label: 'Stash…', icon: Archive, preview: null, onSelect: onStash })
    if (onRestore !== null)
        gitItems.push({ label: 'Restore…', icon: Undo2, preview: null, onSelect: onRestore })
    if (change.status === '?') {
        gitItems.push({
            label: 'Add to .gitignore',
            icon: EyeOff,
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
    return [
        ...gitItems,
        ...historyItems(change.path, null, change.status === '?', openFileHistory),
        ...workingTreeItems(change.path, change.status !== 'D')
    ]
}

// One action on the picked files it applies to.
interface PickedFilesAction {
    fileCount: number
    run(): void
}

export interface PickedFilesActions {
    stage?: PickedFilesAction
    unstage?: PickedFilesAction
    restore?: PickedFilesAction
    stash?: PickedFilesAction
}

/**
 * The right-click menu of several picked files in Changes. Show history, Blame, Open and Show in folder stay but are
 * greyed out.
 */
export function pickedFilesMenuItems(paths: string[], actions: PickedFilesActions): PopupMenuItem[] {
    const actionItem = (
        action: PickedFilesAction | undefined,
        verb: string,
        icon: LucideIcon,
        ending = ''
    ): PopupMenuItem[] =>
        action === undefined
            ? []
            : [
                  {
                      label: `${verb} ${countOf(action.fileCount, 'file')}${ending}`,
                      icon,
                      preview: null,
                      onSelect: action.run
                  }
              ]
    const oneFileItem = (label: string, icon: LucideIcon, startsGroup = false): PopupMenuItem => ({
        label,
        icon,
        preview: null,
        startsGroup,
        disabled: true,
        onSelect: () => {}
    })
    return [
        ...actionItem(actions.stage, 'Stage', Plus),
        ...actionItem(actions.unstage, 'Unstage', Minus),
        ...actionItem(actions.stash, 'Stash', Archive, '…'),
        ...actionItem(actions.restore, 'Restore', Undo2, '…'),
        oneFileItem('Show history', History, true),
        oneFileItem('Blame', FileUser),
        oneFileItem('Open', ExternalLink, true),
        oneFileItem('Show in folder', FolderOpen),
        {
            label: 'Copy relative paths',
            icon: Copy,
            preview: null,
            startsGroup: true,
            onSelect: () => copyText(paths.join('\n'), `${paths.length} relative paths`)
        }
    ]
}

/** The right-click menu of a file in a commit in History. */
export function historyFileMenuItems(
    commitHash: string,
    change: FileChange,
    isInWorkingTree: boolean,
    openFileHistory: OpenFileHistory
): PopupMenuItem[] {
    // A commit that deletes the file no longer has it, so its parent's version opens.
    const fromParent = change.status === 'D'
    return [
        {
            label: 'Open this version',
            icon: FileClock,
            preview: openFileVersionPreview(commitHash, change.path, fromParent),
            ...(isOpenableFile(change.path)
                ? {}
                : { tooltip: 'Shows the copy in its folder, because opening it could run it.' }),
            onSelect: () => reportFailure(window.api.openFileVersion(commitHash, change.path, fromParent))
        },
        ...historyItems(change.path, commitHash, change.status === '?', openFileHistory),
        ...workingTreeItems(change.path, isInWorkingTree)
    ]
}
