import Fuse, { type FuseOptionKey, type FuseResult, type IFuseOptions } from 'fuse.js'

// Start and end index of a matched part of a text, both included.
export type MatchRange = readonly [number, number]

export type MatchMode = 'fuzzy' | 'exact' | 'prefix' | 'words'

// Matches of a single character count only when the query is a single character.
function fuzzyOptions(query: string): IFuseOptions<unknown> {
    return { threshold: 0.35, ignoreLocation: true, minMatchCharLength: Math.min(2, query.length) }
}

// Where the query first matches in a result: where it appears as typed, or else the first character the loose
// match found.
function matchStart(result: FuseResult<unknown>, lowerCaseQuery: string): number {
    const starts = (result.matches ?? []).map((match) => {
        const typedStart = match.value?.toLowerCase().indexOf(lowerCaseQuery) ?? -1
        return typedStart !== -1 ? typedStart : (match.indices[0]?.[0] ?? Number.MAX_SAFE_INTEGER)
    })
    return Math.min(Number.MAX_SAFE_INTEGER, ...starts)
}

// Items that loosely match the query, the ones whose match starts nearest the beginning first, and the best match
// first among those. Every item, in its order, when the query is blank.
export function fuzzyFilter<Item>(
    items: readonly Item[],
    query: string,
    keys?: FuseOptionKey<Item>[]
): Item[] {
    const trimmedQuery = query.trim()
    if (trimmedQuery === '') return [...items]
    const options = { ...fuzzyOptions(trimmedQuery), includeMatches: true }
    const search = new Fuse(
        items,
        (keys === undefined ? options : { ...options, keys }) as IFuseOptions<Item>
    )
    const lowerCaseQuery = trimmedQuery.toLowerCase()
    return search
        .search(trimmedQuery)
        .map((result) => ({ item: result.item, start: matchStart(result, lowerCaseQuery) }))
        .toSorted((first, second) => first.start - second.start)
        .map(({ item }) => item)
}

function fuzzyRanges(text: string, query: string): MatchRange[] {
    const [result] = new Fuse([text], { ...fuzzyOptions(query), includeMatches: true }).search(query)
    return (result?.matches?.[0]?.indices ?? []).map(([start, end]) => [start, end] as const)
}

function exactRanges(text: string, query: string, prefixOnly: boolean): MatchRange[] {
    const lowerText = text.toLowerCase()
    const lowerQuery = query.toLowerCase()
    const ranges: MatchRange[] = []
    let start = lowerText.indexOf(lowerQuery)
    while (start !== -1 && (!prefixOnly || start === 0)) {
        ranges.push([start, start + lowerQuery.length - 1])
        start = lowerText.indexOf(lowerQuery, start + lowerQuery.length)
    }
    return ranges
}

/** The lower case words of a query or phrase, split on whitespace, dots and hyphens. */
export function queryWords(query: string): string[] {
    return query
        .toLowerCase()
        .split(/[\s.-]+/)
        .filter((word) => word !== '')
}

// The whole query where the text has it as typed, or else every word of the query.
function wordRanges(text: string, query: string): MatchRange[] {
    const wholeQueryRanges = exactRanges(text, query, false)
    if (wholeQueryRanges.length > 0) return wholeQueryRanges
    const ranges = queryWords(query)
        .flatMap((word) => exactRanges(text, word, false))
        .toSorted((first, second) => first[0] - second[0])
    const merged: MatchRange[] = []
    for (const [start, end] of ranges) {
        const last = merged.at(-1)
        if (last !== undefined && start <= last[1] + 1) {
            merged[merged.length - 1] = [last[0], Math.max(last[1], end)]
        } else {
            merged.push([start, end])
        }
    }
    return merged
}

// The parts of the text that the query matches, in order, without overlaps.
export function matchRanges(text: string, query: string, mode: MatchMode): MatchRange[] {
    const trimmedQuery = query.trim()
    if (trimmedQuery === '' || text === '') return []
    if (mode === 'fuzzy') return fuzzyRanges(text, trimmedQuery)
    if (mode === 'words') return wordRanges(text, trimmedQuery)
    return exactRanges(text, trimmedQuery, mode === 'prefix')
}
