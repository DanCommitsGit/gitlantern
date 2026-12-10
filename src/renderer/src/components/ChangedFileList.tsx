import type { FileChange } from '../../../shared/repository-types'
import { pathLabelOf } from '../changed-files'
import { FilePath } from './FilePath'
import { RowMenu, type RowMenuItem } from './RowMenu'
import { StatusBadge } from './StatusBadge'

interface ChangedFileListProps {
    files: FileChange[] | null
    selectedPath: string | null
    className: string
    // Each file's right-click menu; without it the files have none.
    menuItemsOf?(file: FileChange): RowMenuItem[]
    onSelect(path: string): void
}

export function ChangedFileList({
    files,
    selectedPath,
    className,
    menuItemsOf,
    onSelect
}: ChangedFileListProps): React.JSX.Element {
    return (
        <ul className={className}>
            {files?.map((file) => {
                const row = (
                    <li key={file.path} className="list-row pr-0" data-selected={file.path === selectedPath}>
                        <button
                            className="list-row-select"
                            type="button"
                            title={pathLabelOf(file)}
                            aria-current={file.path === selectedPath}
                            onClick={() => onSelect(file.path)}
                        >
                            <StatusBadge status={file.status} />
                            <FilePath path={file.path} />
                        </button>
                    </li>
                )
                return menuItemsOf === undefined ? (
                    row
                ) : (
                    <RowMenu key={file.path} items={menuItemsOf(file)}>
                        {row}
                    </RowMenu>
                )
            })}
        </ul>
    )
}
