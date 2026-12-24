import { useState } from 'react'
import { useSearchFocus } from './search/use-search-focus'

export interface FileSearchState {
    search: string
    setSearch(search: string): void
    // True when the search hides the files that don't match.
    isSearching: boolean
    isSearchFocused: boolean
    focusHandlers: { onFocus(): void; onBlur(): void }
}

/** The search of a file list. It empties when the list runs out of files. */
export function useFileSearch(hasFiles: boolean): FileSearchState {
    const [search, setSearch] = useState('')
    const { isSearchFocused, focusHandlers } = useSearchFocus()
    if (!hasFiles && search !== '') setSearch('')
    return { search, setSearch, isSearching: search.trim() !== '', isSearchFocused, focusHandlers }
}
