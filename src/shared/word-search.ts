import { fuzzyFilter, queryWords, type MatchMode } from './text-search'

export interface SearchTexts {
    /** The texts to search that the item shows. */
    visible: readonly string[]
    /** Phrases that also find the item. They are never shown. */
    searchWords?: readonly string[]
}

export interface WordSearchResult<Item> {
    items: Item[]
    /** How to highlight the matches. */
    matchMode: MatchMode
}

// Where a match ranks: the group, then the position in the visible text. Lower comes first.
type Rank = readonly [group: number, position: number]

function firstPosition(visible: readonly string[], part: string): number {
    const positions = visible.map((text) => text.indexOf(part)).filter((position) => position !== -1)
    return positions.length === 0 ? -1 : Math.min(...positions)
}

// Both the query and the texts are in lower case. Null when the item doesn't match.
function rankOf(
    query: string,
    words: readonly string[],
    visible: readonly string[],
    phraseWords: readonly string[]
): Rank | null {
    const wholeQueryPosition = firstPosition(visible, query)
    if (wholeQueryPosition !== -1) return [0, wholeQueryPosition]
    if (words.length === 0) return null
    const isVisible = (word: string): boolean => firstPosition(visible, word) !== -1
    if (words.every(isVisible)) return [1, firstPosition(visible, words[0])]
    const isFound = (word: string): boolean =>
        isVisible(word) || phraseWords.some((phraseWord) => phraseWord.startsWith(word))
    return words.every(isFound) ? [2, 0] : null
}

/**
 * The items that have every word of the query in a visible text, or at the start of a word of a search phrase.
 * Items with the words in their visible texts come first. When no item matches, the items whose visible texts
 * loosely match. Every item, in its order, when the query is blank.
 */
export function searchByWords<Item>(
    items: readonly Item[],
    query: string,
    textsOf: (item: Item) => SearchTexts
): WordSearchResult<Item> {
    const lowerCaseQuery = query.trim().toLowerCase()
    if (lowerCaseQuery === '') return { items: [...items], matchMode: 'words' }
    const words = queryWords(lowerCaseQuery)

    const matches = items.flatMap((item) => {
        const { visible, searchWords = [] } = textsOf(item)
        const rank = rankOf(
            lowerCaseQuery,
            words,
            visible.map((text) => text.toLowerCase()),
            searchWords.flatMap(queryWords)
        )
        return rank === null ? [] : [{ item, rank }]
    })
    if (matches.length > 0) {
        const ranked = matches.toSorted(
            (first, second) => first.rank[0] - second.rank[0] || first.rank[1] - second.rank[1]
        )
        return { items: ranked.map(({ item }) => item), matchMode: 'words' }
    }

    const entries = items.map((item) => ({ item, visible: [...textsOf(item).visible] }))
    return {
        items: fuzzyFilter(entries, query, ['visible']).map(({ item }) => item),
        matchMode: 'fuzzy'
    }
}
