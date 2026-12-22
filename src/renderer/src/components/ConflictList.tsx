import { Check, FileCheck } from 'lucide-react'
import type { CommandRecord } from '../../../shared/command-record'
import { stageFilesAction } from '../../../shared/git-actions'
import type { FileChange } from '../../../shared/repository-types'
import { previewAction } from '../command-preview'
import { sideLabelOf, type ConflictSides } from '../conflict-sides'
import { openFileItem } from '../file-menu-items'
import { GLOSSARY } from '../glossary'
import type { FileSelection, SelectedChange } from '../selected-change'
import { keepSidePreview, useKeepSide } from '../use-keep-side'
import { useStaging } from '../use-staging'
import { FilePath } from './FilePath'
import { Hint } from './Hint'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { StatusBadge } from './StatusBadge'

interface ConflictListProps {
    conflicts: FileChange[]
    selected: SelectedChange | null
    sides: ConflictSides
    onSelect(selection: FileSelection): void
    runCommand(command: () => Promise<CommandRecord | null>): Promise<CommandRecord | null>
}

export function ConflictList({
    conflicts,
    selected,
    sides,
    onSelect,
    runCommand
}: ConflictListProps): React.JSX.Element {
    const staging = useStaging()
    const keepSide = useKeepSide(runCommand)

    function menuItemsFor(path: string): PopupMenuItem[] {
        return [
            ...(['ours', 'theirs'] as const).map((side) => ({
                label: `Use ${sideLabelOf(sides, side, false)} for the whole file`,
                icon: FileCheck,
                preview: keepSidePreview(sides, side, path),
                onSelect: () => void keepSide(path, side)
            })),
            openFileItem(path),
            {
                label: 'Mark as resolved',
                icon: Check,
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
                        <ContextMenu key={change.path} items={menuItemsFor(change.path)}>
                            <li className="list-row" data-selected={isSelected}>
                                <button
                                    className="list-row-select"
                                    type="button"
                                    title={change.path}
                                    aria-current={isSelected}
                                    onClick={() => onSelect({ path: change.path, staged: false })}
                                >
                                    <StatusBadge status={change.status} />
                                    <FilePath path={change.path} />
                                </button>
                            </li>
                        </ContextMenu>
                    )
                })}
            </ul>
        </div>
    )
}
