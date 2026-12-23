import { Undo2, type LucideIcon } from 'lucide-react'
import type { KeyboardEvent, MouseEvent } from 'react'
import type { FileChange } from '../../../shared/repository-types'
import type { CommandPreview } from '../command-preview'
import { CommandButton } from './CommandButton'
import { FilePath } from './FilePath'
import { ContextMenu } from './ContextMenu'
import type { PopupMenuItem } from '../popup-menu-item'
import { StatusBadge } from './StatusBadge'
import { RepositoryChangeButton } from './RepositoryChangeButton'

interface FileRowProps {
    change: FileChange
    isSelected: boolean
    actionLabel: string
    actionIcon: LucideIcon
    actionPreview: CommandPreview
    onSelect(event: MouseEvent): void
    onKeyDown(event: KeyboardEvent<HTMLElement>): void
    onAction(): void
    // Opens the Restore dialog. Rows without this prop show no Restore button.
    onRestore?(): void
    menuItems: PopupMenuItem[]
}

export function FileRow({
    change,
    isSelected,
    actionLabel,
    actionIcon: ActionIcon,
    actionPreview,
    onSelect,
    onKeyDown,
    onAction,
    onRestore,
    menuItems
}: FileRowProps): React.JSX.Element {
    return (
        <ContextMenu items={menuItems}>
            <li className="list-row group" data-selected={isSelected}>
                <button
                    className="list-row-select"
                    type="button"
                    title={change.originalPath ? `${change.originalPath} → ${change.path}` : change.path}
                    aria-current={isSelected}
                    data-file-row
                    onClick={onSelect}
                    onKeyDown={onKeyDown}
                >
                    <StatusBadge status={change.status} />
                    <FilePath path={change.path} />
                </button>
                {onRestore && (
                    <RepositoryChangeButton
                        className="button button-quiet button-icon invisible group-focus-within:visible group-hover:visible group-data-[selected=true]:visible"
                        aria-label={`Restore ${change.path}`}
                        title={`Restore ${change.path}`}
                        onClick={onRestore}
                    >
                        <Undo2 className="size-4 flex-none" />
                    </RepositoryChangeButton>
                )}
                <CommandButton
                    className="button button-quiet button-icon invisible group-focus-within:visible group-hover:visible group-data-[selected=true]:visible"
                    aria-label={`${actionLabel} ${change.path}`}
                    preview={actionPreview}
                    onClick={onAction}
                >
                    <ActionIcon className="size-4 flex-none" />
                </CommandButton>
            </li>
        </ContextMenu>
    )
}
