import type { Commit } from '../../shared/history-types'
import { fuzzyFilter } from '../../shared/text-search'
import { moveTitle, type ListedMove } from './reflog-text'

// The items whose commit hash starts with the search or whose texts loosely match it, in their given order.
function matching<Item>(
    items: readonly Item[],
    search: string,
    commitOf: (item: Item) => Commit,
    textsOf: (item: Item) => string[]
): readonly Item[] {
    const lowerCaseSearch = search.trim().toLowerCase()
    if (lowerCaseSearch === '') return items
    const searchable = items.map((item) => {
        const { subject, body, authorName, authorEmail } = commitOf(item)
        return { item, texts: [...textsOf(item), subject, body, authorName, authorEmail] }
    })
    const looseMatches = new Set(fuzzyFilter(searchable, lowerCaseSearch, ['texts']).map(({ item }) => item))
    return items.filter((item) => commitOf(item).hash.startsWith(lowerCaseSearch) || looseMatches.has(item))
}

export function searchMoves(moves: readonly ListedMove[], search: string): readonly ListedMove[] {
    return matching(
        moves,
        search,
        ({ move }) => move.commit,
        ({ move }) => [moveTitle(move), move.message]
    )
}

export function searchOldStashes(stashes: readonly Commit[], search: string): readonly Commit[] {
    return matching(
        stashes,
        search,
        (stash) => stash,
        () => []
    )
}
