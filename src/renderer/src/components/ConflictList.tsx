import type { FileChange } from '../../../shared/repository-types'
import { GLOSSARY } from '../glossary'
import type { FileSelection, SelectedChange } from '../selected-change'
import { Hint } from './Hint'
import { StatusBadge } from './StatusBadge'

interface ConflictListProps {
    conflicts: FileChange[]
    selected: SelectedChange | null
    onSelect(selection: FileSelection): void
}

export function ConflictList({ conflicts, selected, onSelect }: ConflictListProps): React.JSX.Element {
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
                        <li key={change.path} className="list-row" data-selected={isSelected}>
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
                    )
                })}
            </ul>
        </div>
    )
}
