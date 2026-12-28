import { useMemo } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import { fuzzyFilter } from '../../../shared/text-search'
import { displayedChangeOf, listChangedFiles, stagedStateOf, type ChangedFile } from '../changed-files'
import type { CommandPreview } from '../command-preview'
import {
    pathsOf,
    stageAllPreview,
    stageFilePreview,
    stageRestOfFilePreview,
    stageShownPreview,
    unstageAllPreview,
    unstageFilePreview,
    unstageShownPreview
} from '../file-action-previews'
import { useOpenFileHistory } from '../file-history'
import { changesFileMenuItems, pickedFilesMenuItems } from '../file-menu-items'
import { pickedFilesAmong } from '../list-picking'
import type { PopupMenuItem } from '../popup-menu-item'
import type { FileSelection, SelectedChange } from '../selected-change'
import { useFilePicking } from '../use-file-picking'
import { useFileSearch } from '../use-file-search'
import { SearchHighlight } from '../search/SearchHighlight'
import { useStaging } from '../use-staging'
import type { StashDialogState } from '../use-stash-actions'
import { CommandControl } from './CommandControl'
import { FilePath } from './FilePath'
import { FileSearch } from './FileSearch'
import { ContextMenu } from './ContextMenu'
import { StatusBadge } from './StatusBadge'
import { RepositoryChangeButton } from './RepositoryChangeButton'

interface FileChecklistProps {
    isShown: boolean
    status: RepositoryStatus
    selected: SelectedChange | null
    onSelect(selection: FileSelection): void
    runCommand(command: () => Promise<CommandRecord>): void
    onRestore(changes: FileChange[]): void
    // Null when stashing isn't available.
    onStash: ((state: StashDialogState) => void) | null
}

export function FileChecklist({
    isShown,
    status,
    selected,
    onSelect,
    runCommand,
    onRestore,
    onStash
}: FileChecklistProps): React.JSX.Element {
    const staging = useStaging()
    const openFileHistory = useOpenFileHistory()
    const files = useMemo(() => listChangedFiles(status), [status])
    const fileSearch = useFileSearch(files.length > 0)
    const { search, isSearching } = fileSearch
    // The files the search shows. Staging and picking use only these.
    const shownFiles = useMemo(() => fuzzyFilter(files, search, ['path']), [files, search])
    const allStaged = shownFiles.length > 0 && shownFiles.every((file) => stagedStateOf(file) === 'staged')
    const noneStaged = shownFiles.every((file) => file.staged === undefined)
    const shownUnstagedPaths = shownFiles.flatMap((file) => (file.unstaged ? [file.path] : []))
    const shownStaged = shownFiles.flatMap((file) => (file.staged ? [file.staged] : []))
    const picking = useFilePicking(
        shownFiles.map((file) => file.path),
        selected?.change.path ?? null,
        (path) => {
            const file = files.find((listed) => listed.path === path) as ChangedFile
            onSelect({ path, staged: stagedStateOf(file) === 'staged' })
        }
    )
    const pickedFiles = pickedFilesAmong(shownFiles, picking.isPicked)

    function headerPreview(): CommandPreview {
        if (!isSearching) return allStaged ? unstageAllPreview(status.hasCommits) : stageAllPreview()
        return allStaged
            ? unstageShownPreview(shownStaged, status.hasCommits)
            : stageShownPreview(shownUnstagedPaths)
    }

    function toggleAll(): void {
        if (allStaged) {
            runCommand(() =>
                isSearching ? window.api.unstageFiles(shownStaged.flatMap(pathsOf)) : window.api.unstageAll()
            )
        } else if (isSearching) {
            staging.stageFiles(shownUnstagedPaths)
        } else {
            staging.stageAll()
        }
    }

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

    const list = (
        <div className="list-scroll">
            <div className="pane-head">
                {shownFiles.length > 0 && (
                    <CommandControl
                        preview={headerPreview()}
                        render={
                            <input
                                className="flex-none cursor-pointer accent-ink"
                                type="checkbox"
                                aria-label={isSearching ? 'Shown changed files' : 'All changed files'}
                                checked={allStaged}
                                ref={(input) => {
                                    if (input) input.indeterminate = !allStaged && !noneStaged
                                }}
                                onChange={toggleAll}
                            />
                        }
                    />
                )}
                <span className="min-w-0 flex-1">
                    {isSearching && `${shownFiles.length} of `}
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
                {shownFiles.map((file) => {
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
                                    <span className="pill bg-hover text-ink-2">
                                        <span className="centered-label">Part</span>
                                    </span>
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

    return (
        <>
            {files.length > 0 && (
                <FileSearch
                    isShown={isShown}
                    fileSearch={fileSearch}
                    hasNoMatch={isSearching && shownFiles.length === 0}
                />
            )}
            <SearchHighlight query={search} mode="fuzzy" isSearchFocused={fileSearch.isSearchFocused}>
                {list}
            </SearchHighlight>
        </>
    )
}
