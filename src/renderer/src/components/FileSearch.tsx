import type { FileSearchState } from '../use-file-search'
import { useFindCommand } from '../use-find-command'

interface FileSearchProps {
    fileSearch: FileSearchState
    hasNoMatch: boolean
    // True while the Changes view is the one shown.
    isShown: boolean
}

/** The search box above the changed files. */
export function FileSearch({ fileSearch, hasNoMatch, isShown }: FileSearchProps): React.JSX.Element {
    const searchRef = useFindCommand(isShown)
    return (
        <div className="flex flex-none flex-col gap-1.5 px-3 py-2">
            <input
                ref={searchRef}
                className="input"
                type="search"
                aria-label="Search files"
                placeholder="Search files"
                value={fileSearch.search}
                onChange={(event) => fileSearch.setSearch(event.target.value)}
                {...fileSearch.focusHandlers}
            />
            {hasNoMatch && <p className="text-small text-ink-2">No matching files</p>}
        </div>
    )
}
