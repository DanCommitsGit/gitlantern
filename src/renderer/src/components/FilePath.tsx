import { fileNameAndFolderOf } from '../changed-files'
import { HighlightedText } from '../search/SearchHighlight'

type FilePathProps = React.ComponentProps<'span'> & { path: string }

/** A file's name, then its folder in gray, then the children. A long line is cut at the end, so the name is cut last. */
export function FilePath({ path, className = '', children, ...spanProps }: FilePathProps): React.JSX.Element {
    const { name, folder } = fileNameAndFolderOf(path)
    return (
        <span {...spanProps} className={`centered-label -my-1 flex-1 py-1 ${className}`}>
            <HighlightedText text={name} />
            {folder !== '' && (
                <>
                    {' '}
                    <span className="ml-1 text-ink-3">
                        <HighlightedText text={folder} />
                    </span>
                </>
            )}
            {children}
        </span>
    )
}
