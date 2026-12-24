import { Minus, Plus } from 'lucide-react'
import { useMemo } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import { fuzzyFilter } from '../../../shared/text-search'
import { restorableChangesOf } from '../changed-files'
import {
    pathsOf,
    stageAllPreview,
    stageFilePreview,
    stageShownPreview,
    unstageAllPreview,
    unstageFilePreview,
    unstageShownPreview
} from '../file-action-previews'
import { useOpenFileHistory } from '../file-history'
import { changesFileMenuItems, pickedFilesMenuItems, type PickedFilesActions } from '../file-menu-items'
import { pickedFilesAmong } from '../list-picking'
import type { PopupMenuItem } from '../popup-menu-item'
import { useFilePicking } from '../use-file-picking'
import { useFileSearch } from '../use-file-search'
import { GLOSSARY } from '../glossary'
import { useStaging } from '../use-staging'
import type { FileSelection, SelectedChange } from '../selected-change'
import type { StashDialogState } from '../use-stash-actions'
import { SearchHighlight } from '../search/SearchHighlight'
import { CommandButton } from './CommandButton'
import { FileListHeader } from './FileListHeader'
import { FileRow } from './FileRow'
import { FileSearch } from './FileSearch'
import { Hint } from './Hint'
import { RepositoryChangeButton } from './RepositoryChangeButton'

interface FileListsProps {
    isShown: boolean
    status: RepositoryStatus
    selected: SelectedChange | null
    onSelect(selection: FileSelection): void
    runCommand(command: () => Promise<CommandRecord>): void
    onRestore(changes: FileChange[]): void
    // Null when stashing isn't available.
    onStash: ((state: StashDialogState) => void) | null
}

export function FileLists({
    isShown,
    status,
    selected,
    onSelect,
    runCommand,
    onRestore,
    onStash
}: FileListsProps): React.JSX.Element {
    const staging = useStaging()
    const openFileHistory = useOpenFileHistory()
    const hasFiles = status.unstaged.length + status.staged.length > 0
    const fileSearch = useFileSearch(hasFiles)
    const { search, isSearching } = fileSearch
    // The files the search shows. Staging, restoring and picking use only these.
    const shownUnstaged = useMemo(
        () => fuzzyFilter(status.unstaged, search, ['path']),
        [status.unstaged, search]
    )
    const shownStaged = useMemo(() => fuzzyFilter(status.staged, search, ['path']), [status.staged, search])
    const countText = (shownCount: number, count: number): string =>
        isSearching && count > 0 ? `${shownCount} of ${count}` : `${count}`
    const restorableChanges = restorableChangesOf({ ...status, unstaged: shownUnstaged })
    const unstagedPicking = useFilePicking(
        shownUnstaged.map((change) => change.path),
        selected !== null && !selected.staged ? selected.change.path : null,
        (path) => onSelect({ path, staged: false })
    )
    const stagedPicking = useFilePicking(
        shownStaged.map((change) => change.path),
        selected !== null && selected.staged ? selected.change.path : null,
        (path) => onSelect({ path, staged: true })
    )
    const pickedUnstaged = pickedFilesAmong(shownUnstaged, unstagedPicking.isPicked)
    const pickedStaged = pickedFilesAmong(shownStaged, stagedPicking.isPicked)

    const stashOf = (paths: string[]): (() => void) | null =>
        onStash && (() => onStash({ kind: 'files', paths }))
    const stashAction = (changes: FileChange[]): PickedFilesActions['stash'] => {
        const run = stashOf(changes.map(({ path }) => path))
        return run === null ? undefined : { fileCount: changes.length, run }
    }

    const unstagedMenuItems = (change: FileChange, restore: (() => void) | undefined): PopupMenuItem[] =>
        pickedUnstaged.length > 1 && unstagedPicking.isPicked(change.path)
            ? pickedFilesMenuItems(
                  pickedUnstaged.map(({ path }) => path),
                  {
                      stage: {
                          fileCount: pickedUnstaged.length,
                          run: () => staging.stageFiles(pickedUnstaged.map(({ path }) => path))
                      },
                      restore: { fileCount: pickedUnstaged.length, run: () => onRestore(pickedUnstaged) },
                      stash: stashAction(pickedUnstaged)
                  }
              )
            : changesFileMenuItems(change, restore ?? null, stashOf([change.path]), openFileHistory)
    const stagedMenuItems = (change: FileChange): PopupMenuItem[] =>
        pickedStaged.length > 1 && stagedPicking.isPicked(change.path)
            ? pickedFilesMenuItems(
                  pickedStaged.map(({ path }) => path),
                  {
                      unstage: {
                          fileCount: pickedStaged.length,
                          run: () => runCommand(() => window.api.unstageFiles(pickedStaged.flatMap(pathsOf)))
                      },
                      stash: stashAction(pickedStaged)
                  }
              )
            : changesFileMenuItems(change, null, stashOf([change.path]), openFileHistory)

    const lists = (
        <div className="list-scroll">
            <FileListHeader
                label={<Hint entry={GLOSSARY.unstaged}>Unstaged</Hint>}
                countText={countText(shownUnstaged.length, status.unstaged.length)}
            >
                {restorableChanges.length > 0 && (
                    <RepositoryChangeButton
                        className="button button-quiet"
                        onClick={() => onRestore(restorableChanges)}
                    >
                        {isSearching ? 'Restore shown' : 'Restore all'}
                    </RepositoryChangeButton>
                )}
                {shownUnstaged.length > 0 && (
                    <CommandButton
                        className="button button-quiet"
                        preview={
                            isSearching
                                ? stageShownPreview(shownUnstaged.map(({ path }) => path))
                                : stageAllPreview()
                        }
                        onClick={() =>
                            isSearching
                                ? staging.stageFiles(shownUnstaged.map(({ path }) => path))
                                : staging.stageAll()
                        }
                    >
                        {isSearching ? 'Stage shown' : 'Stage all'}
                    </CommandButton>
                )}
            </FileListHeader>
            <ul>
                {shownUnstaged.map((change) => {
                    const restore = change.status === 'U' ? undefined : () => onRestore([change])
                    return (
                        <FileRow
                            key={change.path}
                            change={change}
                            isSelected={unstagedPicking.isPicked(change.path)}
                            actionLabel="Stage"
                            actionIcon={Plus}
                            actionPreview={stageFilePreview(change.path)}
                            onSelect={(event) => unstagedPicking.onRowClick(event, change.path)}
                            onKeyDown={(event) => unstagedPicking.onRowKeyDown(event, change.path)}
                            onAction={() => staging.stageFiles([change.path])}
                            onRestore={restore}
                            menuItems={unstagedMenuItems(change, restore)}
                        />
                    )
                })}
            </ul>

            <FileListHeader
                label={<Hint entry={GLOSSARY.staged}>Staged</Hint>}
                countText={countText(shownStaged.length, status.staged.length)}
                className="border-t border-line"
            >
                {status.staged.length > 0 && onStash && (
                    <RepositoryChangeButton
                        className="button button-quiet"
                        onClick={() => onStash({ kind: 'staged' })}
                    >
                        Stash staged…
                    </RepositoryChangeButton>
                )}
                {shownStaged.length > 0 && (
                    <CommandButton
                        className="button button-quiet"
                        preview={
                            isSearching
                                ? unstageShownPreview(shownStaged, status.hasCommits)
                                : unstageAllPreview(status.hasCommits)
                        }
                        onClick={() =>
                            runCommand(() =>
                                isSearching
                                    ? window.api.unstageFiles(shownStaged.flatMap(pathsOf))
                                    : window.api.unstageAll()
                            )
                        }
                    >
                        {isSearching ? 'Unstage shown' : 'Unstage all'}
                    </CommandButton>
                )}
            </FileListHeader>
            <ul>
                {shownStaged.map((change) => (
                    <FileRow
                        key={change.path}
                        change={change}
                        isSelected={stagedPicking.isPicked(change.path)}
                        actionLabel="Unstage"
                        actionIcon={Minus}
                        actionPreview={unstageFilePreview(change, status.hasCommits)}
                        onSelect={(event) => stagedPicking.onRowClick(event, change.path)}
                        onKeyDown={(event) => stagedPicking.onRowKeyDown(event, change.path)}
                        onAction={() => runCommand(() => window.api.unstageFiles(pathsOf(change)))}
                        menuItems={stagedMenuItems(change)}
                    />
                ))}
            </ul>
        </div>
    )

    return (
        <>
            {hasFiles && (
                <FileSearch
                    isShown={isShown}
                    fileSearch={fileSearch}
                    hasNoMatch={isSearching && shownUnstaged.length + shownStaged.length === 0}
                />
            )}
            <SearchHighlight query={search} mode="fuzzy" isSearchFocused={fileSearch.isSearchFocused}>
                {lists}
            </SearchHighlight>
        </>
    )
}
