import { createContext, useContext, type ReactNode } from 'react'
import { matchRanges, type MatchMode } from '../../../shared/text-search'

// The search whose matches are highlighted, or null for no highlights.
const SearchHighlightContext = createContext<{ query: string; mode: MatchMode } | null>(null)

interface SearchHighlightProps {
    query: string
    mode: MatchMode
    // Highlights show only while the search box has focus.
    isSearchFocused: boolean
    children: ReactNode
}

export function SearchHighlight({
    query,
    mode,
    isSearchFocused,
    children
}: SearchHighlightProps): React.JSX.Element {
    return (
        <SearchHighlightContext.Provider value={isSearchFocused ? { query, mode } : null}>
            {children}
        </SearchHighlightContext.Provider>
    )
}

interface HighlightedTextProps {
    text: string
    // Overrides the search's mode, such as 'prefix' for a commit hash.
    mode?: MatchMode
}

// Text with the parts that match the surrounding SearchHighlight marked.
export function HighlightedText({ text, mode }: HighlightedTextProps): React.JSX.Element {
    const search = useContext(SearchHighlightContext)
    if (search === null) return <>{text}</>
    const ranges = matchRanges(text, search.query, mode ?? search.mode)
    if (ranges.length === 0) return <>{text}</>

    const parts: ReactNode[] = []
    let shownUpTo = 0
    for (const [start, end] of ranges) {
        if (start > shownUpTo) parts.push(text.slice(shownUpTo, start))
        parts.push(
            <mark key={start} className="search-match">
                {text.slice(start, end + 1)}
            </mark>
        )
        shownUpTo = end + 1
    }
    parts.push(text.slice(shownUpTo))
    return <>{parts}</>
}
