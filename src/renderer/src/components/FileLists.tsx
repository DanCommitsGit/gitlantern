import { Minus, Plus } from 'lucide-react'
import type { CommandRecord } from '../../../shared/command-record'
import type { FileChange, RepositoryStatus } from '../../../shared/repository-types'
import { restorableChangesOf } from '../changed-files'
import {
    pathsOf,
    stageAllPreview,
    stageFilePreview,
    unstageAllPreview,
    unstageFilePreview
} from '../file-action-previews'
import { useOpenFileHistory } from '../file-history'
import { changesFileMenuItems, pickedFilesMenuItems } from '../file-menu-items'
import type { PopupMenuItem } from '../popup-menu-item'
import { useFilePicking } from '../use-file-picking'
import { GLOSSARY } from '../glossary'
import { useStaging } from '../use-staging'
import type { FileSelection, SelectedChange } from '../selected-change'
import { CommandButton } from './CommandButton'
import { FileRow } from './FileRow'
import { Hint } from './Hint'

interface FileListsProps {
    status: RepositoryStatus
    selected: SelectedChange | null
    onSelect(selection: FileSelection): void
    runCommand(command: () => Promise<CommandRecord>): void
    onRestore(changes: FileChange[]): void
}

export function FileLists({
    status,
    selected,
    onSelect,
    runCommand,
    onRestore
}: FileListsProps): React.JSX.Element {
    const staging = useStaging()
    const openFileHistory = useOpenFileHistory()
    const restorableChanges = restorableChangesOf(status)
    const unstagedPicking = useFilePicking(
        status.unstaged.map((change) => change.path),
        selected !== null && !selected.staged ? selected.change.path : null,
        (path) => onSelect({ path, staged: false })
    )
    const stagedPicking = useFilePicking(
        status.staged.map((change) => change.path),
        selected !== null && selected.staged ? selected.change.path : null,
        (path) => onSelect({ path, staged: true })
    )
    const pickedUnstaged = status.unstaged.filter((change) => unstagedPicking.isPicked(change.path))
    const pickedStaged = status.staged.filter((change) => stagedPicking.isPicked(change.path))

    const unstagedMenuItems = (change: FileChange, restore: (() => void) | undefined): PopupMenuItem[] =>
        pickedUnstaged.length > 1 && unstagedPicking.isPicked(change.path)
            ? pickedFilesMenuItems(
                  pickedUnstaged.map(({ path }) => path),
                  {
                      stage: {
                          fileCount: pickedUnstaged.length,
                          run: () => staging.stageFiles(pickedUnstaged.map(({ path }) => path))
                      },
                      restore: { fileCount: pickedUnstaged.length, run: () => onRestore(pickedUnstaged) }
                  }
              )
            : changesFileMenuItems(change, restore ?? null, openFileHistory)
    const stagedMenuItems = (change: FileChange): PopupMenuItem[] =>
        pickedStaged.length > 1 && stagedPicking.isPicked(change.path)
            ? pickedFilesMenuItems(
                  pickedStaged.map(({ path }) => path),
                  {
                      unstage: {
                          fileCount: pickedStaged.length,
                          run: () => runCommand(() => window.api.unstageFiles(pickedStaged.flatMap(pathsOf)))
                      }
                  }
              )
            : changesFileMenuItems(change, null, openFileHistory)

    return (
        <div className="list-scroll">
            <div className="pane-head">
                <span className="min-w-0 flex-1">
                    <Hint entry={GLOSSARY.unstaged}>Unstaged</Hint>
                </span>
                <span className="text-small text-ink-3">{status.unstaged.length}</span>
                {restorableChanges.length > 0 && (
                    <button
                        className="button button-quiet"
                        type="button"
                        onClick={() => onRestore(restorableChanges)}
                    >
                        Restore all
                    </button>
                )}
                {status.unstaged.length > 0 && (
                    <CommandButton
                        className="button button-quiet"
                        preview={stageAllPreview()}
                        onClick={() => staging.stageAll()}
                    >
                        Stage all
                    </CommandButton>
                )}
            </div>
            <ul>
                {status.unstaged.map((change) => {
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

            <div className="pane-head border-t border-line">
                <span className="min-w-0 flex-1">
                    <Hint entry={GLOSSARY.staged}>Staged</Hint>
                </span>
                <span className="text-small text-ink-3">{status.staged.length}</span>
                {status.staged.length > 0 && (
                    <CommandButton
                        className="button button-quiet"
                        preview={unstageAllPreview(status.hasCommits)}
                        onClick={() => runCommand(() => window.api.unstageAll())}
                    >
                        Unstage all
                    </CommandButton>
                )}
            </div>
            <ul>
                {status.staged.map((change) => (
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
}
