import type { CommandRecord } from '../../../shared/command-record'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import { displayedChangeOf, listChangedFiles, stagedStateOf, type ChangedFile } from '../changed-files'
import type { CommandPreview } from '../command-preview'
import {
    pathsOf,
    stageAllPreview,
    stageFilePreview,
    stageRestOfFilePreview,
    unstageAllPreview,
    unstageFilePreview
} from '../file-action-previews'
import { useOpenFileHistory } from '../file-history'
import { changesFileMenuItems, pickedFilesMenuItems } from '../file-menu-items'
import type { PopupMenuItem } from '../popup-menu-item'
import type { FileSelection, SelectedChange } from '../selected-change'
import { useFilePicking } from '../use-file-picking'
import { useStaging } from '../use-staging'
import type { StashDialogState } from '../use-stash-actions'
import { CommandControl } from './CommandControl'
import { FilePath } from './FilePath'
import { ContextMenu } from './ContextMenu'
import { StatusBadge } from './StatusBadge'
import { RepositoryChangeButton } from './RepositoryChangeButton'

interface FileChecklistProps {
    status: RepositoryStatus
    selected: SelectedChange | null
    onSelect(selection: FileSelection): void
    runCommand(command: () => Promise<CommandRecord>): void
    onRestore(changes: FileChange[]): void
    // Null when stashing isn't available.
    onStash: ((state: StashDialogState) => void) | null
}

export function FileChecklist({
    status,
    selected,
    onSelect,
    runCommand,
    onRestore,
    onStash
}: FileChecklistProps): React.JSX.Element {
    const staging = useStaging()
    const openFileHistory = useOpenFileHistory()
    const files = listChangedFiles(status)
    const stagedCount = files.filter((file) => stagedStateOf(file) === 'staged').length
    const allStaged = files.length > 0 && stagedCount === files.length
    const noneStaged = status.staged.length === 0
    const picking = useFilePicking(
        files.map((file) => file.path),
        selected?.change.path ?? null,
        (path) => {
            const file = files.find((listed) => listed.path === path) as ChangedFile
            onSelect({ path, staged: stagedStateOf(file) === 'staged' })
        }
    )
    const pickedFiles = files.filter((file) => picking.isPicked(file.path))

    function pickedMenuItems(): PopupMenuItem[] {
        const unstaged = pickedFiles.flatMap((file) => (file.unstaged ? [file.unstaged] : []))
        const staged = pickedFiles.flatMap((file) => (file.staged ? [file.staged] : []))
        const paths = pickedFiles.map((file) => file.path)
        return pickedFilesMenuItems(paths, {
            ...(onStash
                ? { stash: { fileCount: paths.length, run: () => onStash({ kind: 'files', paths }) } }
                : {}),
            ...(unstaged.length > 0
                ? {
                      stage: {
                          fileCount: unstaged.length,
                          run: () => staging.stageFiles(unstaged.map((change) => change.path))
                      },
                      restore: { fileCount: unstaged.length, run: () => onRestore(unstaged) }
                  }
                : {}),
            ...(staged.length > 0
                ? {
                      unstage: {
                          fileCount: staged.length,
                          run: () => runCommand(() => window.api.unstageFiles(staged.flatMap(pathsOf)))
                      }
                  }
                : {})
        })
    }

    function toggleFile(file: ChangedFile): void {
        if (stagedStateOf(file) === 'staged' && file.staged) {
            const paths = pathsOf(file.staged)
            runCommand(() => window.api.unstageFiles(paths))
        } else {
            staging.stageFiles([file.path])
        }
    }

    function filePreview(file: ChangedFile): CommandPreview {
        switch (stagedStateOf(file)) {
            case 'unstaged':
                return stageFilePreview(file.path)
            case 'partly-staged':
                return stageRestOfFilePreview(file.path)
            case 'staged':
                return unstageFilePreview(displayedChangeOf(file), status.hasCommits)
        }
    }

    return (
        <div className="list-scroll">
            <div className="pane-head">
                {files.length > 0 && (
                    <CommandControl
                        preview={allStaged ? unstageAllPreview(status.hasCommits) : stageAllPreview()}
                        render={
                            <input
                                className="flex-none cursor-pointer accent-ink"
                                type="checkbox"
                                aria-label="All changed files"
                                checked={allStaged}
                                ref={(input) => {
                                    if (input) input.indeterminate = !allStaged && !noneStaged
                                }}
                                onChange={() =>
                                    allStaged ? runCommand(() => window.api.unstageAll()) : staging.stageAll()
                                }
                            />
                        }
                    />
                )}
                <span className="min-w-0 flex-1">
                    {files.length} changed {files.length === 1 ? 'file' : 'files'}
                </span>
                {status.staged.length > 0 && onStash && (
                    <RepositoryChangeButton
                        className="button button-quiet"
                        onClick={() => onStash({ kind: 'staged' })}
                    >
                        Stash staged…
                    </RepositoryChangeButton>
                )}
            </div>
            <ul>
                {files.map((file) => {
                    const state = stagedStateOf(file)
                    const change = displayedChangeOf(file)
                    const unstaged = file.unstaged
                    const row = (
                        <li
                            key={file.path}
                            className="list-row pl-3"
                            data-selected={picking.isPicked(file.path)}
                        >
                            <CommandControl
                                preview={filePreview(file)}
                                render={
                                    <input
                                        className="flex-none cursor-pointer accent-ink"
                                        type="checkbox"
                                        aria-label={file.path}
                                        checked={state === 'staged'}
                                        ref={(input) => {
                                            if (input) input.indeterminate = state === 'partly-staged'
                                        }}
                                        onChange={() => toggleFile(file)}
                                    />
                                }
                            />
                            <button
                                className="list-row-select pl-2"
                                type="button"
                                title={
                                    change.originalPath
                                        ? `${change.originalPath} → ${change.path}`
                                        : change.path
                                }
                                aria-current={selected?.change.path === file.path}
                                data-file-row
                                onClick={(event) => picking.onRowClick(event, file.path)}
                                onKeyDown={(event) => picking.onRowKeyDown(event, file.path)}
                            >
                                <StatusBadge status={change.status} />
                                <FilePath path={file.path} />
                                {state === 'partly-staged' && (
                                    <span className="pill bg-hover text-ink-2">Part</span>
                                )}
                            </button>
                        </li>
                    )
                    const restore =
                        unstaged === undefined || unstaged.status === 'U' ? null : () => onRestore([unstaged])
                    return (
                        <ContextMenu
                            key={file.path}
                            items={
                                pickedFiles.length > 1 && picking.isPicked(file.path)
                                    ? pickedMenuItems()
                                    : changesFileMenuItems(
                                          change,
                                          restore,
                                          onStash && (() => onStash({ kind: 'files', paths: [file.path] })),
                                          openFileHistory
                                      )
                            }
                        >
                            {row}
                        </ContextMenu>
                    )
                })}
            </ul>
        </div>
    )
}
