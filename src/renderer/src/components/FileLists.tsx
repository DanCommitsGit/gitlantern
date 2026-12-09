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
import { changesFileMenuItems } from '../file-menu-items'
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
    const isSelected = (change: FileChange, staged: boolean): boolean =>
        selected !== null && selected.staged === staged && selected.change.path === change.path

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
                            isSelected={isSelected(change, false)}
                            actionLabel="Stage"
                            actionIcon={Plus}
                            actionPreview={stageFilePreview(change.path)}
                            onSelect={() => onSelect({ path: change.path, staged: false })}
                            onAction={() => staging.stageFiles([change.path])}
                            onRestore={restore}
                            menuItems={changesFileMenuItems(change, restore ?? null, openFileHistory)}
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
                        isSelected={isSelected(change, true)}
                        actionLabel="Unstage"
                        actionIcon={Minus}
                        actionPreview={unstageFilePreview(change, status.hasCommits)}
                        onSelect={() => onSelect({ path: change.path, staged: true })}
                        onAction={() => runCommand(() => window.api.unstageFiles(pathsOf(change)))}
                        menuItems={changesFileMenuItems(change, null, openFileHistory)}
                    />
                ))}
            </ul>
        </div>
    )
}
