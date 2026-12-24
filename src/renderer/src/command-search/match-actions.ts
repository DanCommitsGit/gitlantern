import type { MatchMode } from '../../../shared/text-search'
import { searchByWords } from '../../../shared/word-search'
import { orderByHeading } from './action-order'
import type { SearchAction } from './search-action'

export interface ActionMatches {
    // Best match first.
    actions: SearchAction[]
    matchMode: MatchMode
    // The words to highlight in the labels.
    highlightQuery: string
}

export interface ActionGroup {
    value: string
    items: SearchAction[]
}

function runsOption(action: SearchAction, option: string, isStillTyped: boolean): boolean {
    return (action.searchWords ?? []).some((phrase) =>
        phrase.split(' ').some((word) => (isStillTyped ? word.startsWith(option) : word === option))
    )
}

// 0 for a row with the typed git command as a phrase, 1 for a phrase starting with it, and 2 otherwise.
function phraseRank(action: SearchAction, typedCommand: string): number {
    const phrases = (action.searchWords ?? []).map((phrase) => phrase.toLowerCase())
    if (phrases.includes(typedCommand)) return 0
    return phrases.some((phrase) => phrase.startsWith(typedCommand)) ? 1 : 2
}

/**
 * The rows that match what was typed, which may be a git command such as "git commit --amend". Every row, by heading,
 * when nothing is typed.
 */
export function matchActions(actions: readonly SearchAction[], query: string): ActionMatches {
    const tokens = query.split(/\s+/).filter((token) => token !== '')
    if (tokens.length === 0) {
        return { actions: orderByHeading(actions), matchMode: 'words', highlightQuery: '' }
    }
    const isGitCommand = tokens.length > 1 && tokens[0].toLowerCase() === 'git'
    const typed = isGitCommand ? tokens.slice(1) : tokens
    const options = typed.filter((token) => token.startsWith('-'))
    const words = typed.filter((token) => !token.startsWith('-')).join(' ')
    const isLastTokenOpen = !/\s$/.test(query)

    const eligible = actions.filter((action) =>
        options.every((option) => {
            const isStillTyped =
                option === '-' || option === '--' || (isLastTokenOpen && option === typed.at(-1))
            return runsOption(action, option, isStillTyped)
        })
    )
    const result = searchByWords(eligible, words, ({ label, searchWords }) => ({
        visible: [label],
        searchWords
    }))
    // An option has no loose matches.
    const isLooseWithOption = options.length > 0 && result.matchMode === 'fuzzy'
    let matched = isLooseWithOption ? [] : result.items
    let matchMode: MatchMode = isLooseWithOption ? 'words' : result.matchMode
    if (isGitCommand) {
        const typedCommand = tokens.join(' ').toLowerCase()
        const named = eligible.filter((action) => phraseRank(action, typedCommand) < 2)
        if (named.length > 0) {
            const others = matchMode === 'words' ? matched.filter((action) => !named.includes(action)) : []
            matched = [
                ...named.toSorted(
                    (first, second) => phraseRank(first, typedCommand) - phraseRank(second, typedCommand)
                ),
                ...others
            ]
            matchMode = 'words'
        }
    }
    return { actions: matched, matchMode, highlightQuery: words }
}

/** The rows under their headings, in the order each heading first appears. */
export function groupByHeading(actions: readonly SearchAction[]): ActionGroup[] {
    const groups = new Map<string, SearchAction[]>()
    for (const action of actions) {
        groups.set(action.heading, [...(groups.get(action.heading) ?? []), action])
    }
    return [...groups].map(([value, items]) => ({ value, items }))
}
