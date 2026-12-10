import { fileNameAndFolderOf } from '../changed-files'

/** A file's name, then its folder in gray. A long path is cut at the end, so the folder is cut first. */
export function FilePath({ path }: { path: string }): React.JSX.Element {
    const { name, folder } = fileNameAndFolderOf(path)
    return (
        <span className="min-w-0 flex-1 truncate">
            {name} {folder !== '' && <span className="ml-1 text-ink-3">{folder}</span>}
        </span>
    )
}
