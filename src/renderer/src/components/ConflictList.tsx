import type { CommandRecord } from '../../../shared/command-record'
import { stageFilesAction } from '../../../shared/git-actions'
import { NOTIFICATION_SOURCES } from '../../../shared/notifications'
import type { FileChange } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import { sideLabelOf, type ConflictSides } from '../conflict-sides'
import { GLOSSARY } from '../glossary'
import { raiseNotification } from '../notifications/raise-notification'
import type { FileSelection, SelectedChange } from '../selected-change'
import { keepSidePreview, useKeepSide } from '../use-keep-side'
import { useStaging } from '../use-staging'
import { Hint } from './Hint'
import { RowMenu, type RowMenuItem } from './RowMenu'
import { StatusBadge } from './StatusBadge'

interface ConflictListProps {
    conflicts: FileChange[]
    selected: SelectedChange | null
    sides: ConflictSides
    onSelect(selection: FileSelection): void
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
    reportError(error: unknown): void
}

export function ConflictList({
    conflicts,
    selected,
    sides,
    onSelect,
    runCommand,
    reportError
}: ConflictListProps): React.JSX.Element {
    const staging = useStaging()
    const keepSide = useKeepSide(runCommand)

    function menuItemsFor(path: string): RowMenuItem[] {
        return [
            ...(['ours', 'theirs'] as const).map((side) => ({
                label: `Use ${sideLabelOf(sides, side)} for the whole file`,
                preview: keepSidePreview(sides, side, path),
                onSelect: () => void keepSide(path, side)
            })),
            {
                label: 'Open in editor',
                preview: null,
                onSelect: () =>
                    void window.api.openConflictFile(path).then((problem) => {
                        if (problem !== null)
                            raiseNotification('error', problem, NOTIFICATION_SOURCES.conflicts)
                    }, reportError)
            },
            {
                label: 'Mark as resolved',
                preview: previewAction(
                    stageFilesAction([path]),
                    'Marks the conflict as resolved with the file on disk'
                ),
                onSelect: () => staging.stageFiles([path])
            }
        ]
    }

    return (
        <div className="max-h-[40%] flex-none overflow-auto border-b border-line">
            <div className="pane-head">
                <span className="min-w-0 flex-1">
                    <Hint entry={GLOSSARY.conflicts}>Conflicts</Hint>
                </span>
                <span className="text-small text-ink-3">{conflicts.length}</span>
            </div>
            <ul>
                {conflicts.map((change) => {
                    const isSelected = selected?.change.path === change.path && !selected.staged
                    return (
                        <RowMenu key={change.path} items={menuItemsFor(change.path)}>
                            <li className="list-row" data-selected={isSelected}>
                                <button
                                    className="list-row-select"
                                    type="button"
                                    title={change.path}
                                    aria-current={isSelected}
                                    onClick={() => onSelect({ path: change.path, staged: false })}
                                >
                                    <StatusBadge status={change.status} />
                                    <span className="min-w-0 flex-1 truncate">{change.path}</span>
                                </button>
                            </li>
                        </RowMenu>
                    )
                })}
            </ul>
        </div>
    )
}
