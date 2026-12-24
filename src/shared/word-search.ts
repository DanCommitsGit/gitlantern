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

// Where a match ranks: the group, whether it starts in the middle of a word, then its position in the visible text.
// Lower comes first.
type Rank = readonly [group: number, isMidWord: number, position: number]

interface Match {
    isMidWord: number
    position: number
}

const WORD_CHARACTER = /[\p{L}\p{N}]/u

// The first match at the start of a word, or else the first match. Null when no text has the part.
function bestMatch(visible: readonly string[], part: string): Match | null {
    const matches = visible.flatMap((text) => {
        const found: Match[] = []
        for (
            let position = text.indexOf(part);
            position !== -1;
            position = text.indexOf(part, position + 1)
        ) {
            // Punctuation such as a dot has no word start to prefer.
            const isMidWord =
                WORD_CHARACTER.test(part.charAt(0)) && WORD_CHARACTER.test(text.charAt(position - 1)) ? 1 : 0
            found.push({ isMidWord, position })
        }
        return found
    })
    const [best] = matches.toSorted(
        (first, second) => first.isMidWord - second.isMidWord || first.position - second.position
    )
    return best ?? null
}

// Both the query and the texts are in lower case. Null when the item doesn't match.
function rankOf(
    query: string,
    words: readonly string[],
    visible: readonly string[],
    phraseWords: readonly string[]
): Rank | null {
    const wholeQuery = bestMatch(visible, query)
    if (wholeQuery !== null) return [0, wholeQuery.isMidWord, wholeQuery.position]
    if (words.length === 0) return null
    const visibleMatches = words.map((word) => bestMatch(visible, word))
    const isMidWord = Math.max(0, ...visibleMatches.map((match) => match?.isMidWord ?? 0))
    if (visibleMatches.every((match) => match !== null)) return [1, isMidWord, visibleMatches[0]!.position]
    const isFound = (word: string, index: number): boolean =>
        visibleMatches[index] !== null || phraseWords.some((phraseWord) => phraseWord.startsWith(word))
    return words.every(isFound) ? [2, 0, 0] : null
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
            (first, second) =>
                first.rank[0] - second.rank[0] ||
                first.rank[1] - second.rank[1] ||
                first.rank[2] - second.rank[2]
        )
        return { items: ranked.map(({ item }) => item), matchMode: 'words' }
    }

    const entries = items.map((item) => ({ item, visible: [...textsOf(item).visible] }))
    return {
        items: fuzzyFilter(entries, query, ['visible']).map(({ item }) => item),
        matchMode: 'fuzzy'
    }
}
