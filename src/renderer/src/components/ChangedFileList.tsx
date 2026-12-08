import type { FileChange } from '../../../shared/repository-types'
import { pathLabelOf } from '../changed-files'
import { StatusBadge } from './StatusBadge'

interface ChangedFileListProps {
    files: FileChange[] | null
    selectedPath: string | null
    className: string
    onSelect(path: string): void
}

export function ChangedFileList({
    files,
    selectedPath,
    className,
    onSelect
}: ChangedFileListProps): React.JSX.Element {
    return (
        <ul className={className}>
            {files?.map((file) => (
                <li key={file.path} className="list-row pr-0" data-selected={file.path === selectedPath}>
                    <button
                        className="list-row-select"
                        type="button"
                        title={pathLabelOf(file)}
                        aria-current={file.path === selectedPath}
                        onClick={() => onSelect(file.path)}
                    >
                        <StatusBadge status={file.status} />
                        <span className="min-w-0 flex-1 truncate">{file.path}</span>
                    </button>
                </li>
            ))}
        </ul>
    )
}
