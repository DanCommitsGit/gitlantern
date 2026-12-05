import Fuse, { type FuseOptionKey, type IFuseOptions } from 'fuse.js'

// Start and end index of a matched part of a text, both included.
export type MatchRange = readonly [number, number]

export type MatchMode = 'fuzzy' | 'exact' | 'prefix'

const FUZZY_OPTIONS: IFuseOptions<unknown> = {
    threshold: 0.35,
    ignoreLocation: true,
    minMatchCharLength: 2
}

// Items that loosely match the query, best match first. Every item, in its order, when the query is blank.
export function fuzzyFilter<Item>(
    items: readonly Item[],
    query: string,
    keys?: FuseOptionKey<Item>[]
): Item[] {
    if (query.trim() === '') return [...items]
    const search = new Fuse(
        items,
        (keys === undefined ? FUZZY_OPTIONS : { ...FUZZY_OPTIONS, keys }) as IFuseOptions<Item>
    )
    return search.search(query.trim()).map((result) => result.item)
}

function fuzzyRanges(text: string, query: string): MatchRange[] {
    const [result] = new Fuse([text], { ...FUZZY_OPTIONS, includeMatches: true }).search(query)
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

// The parts of the text that the query matches, in order, without overlaps.
export function matchRanges(text: string, query: string, mode: MatchMode): MatchRange[] {
    const trimmedQuery = query.trim()
    if (trimmedQuery === '' || text === '') return []
    return mode === 'fuzzy'
        ? fuzzyRanges(text, trimmedQuery)
        : exactRanges(text, trimmedQuery, mode === 'prefix')
}
