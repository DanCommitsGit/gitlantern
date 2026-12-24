import type { MatchMode } from '../../../shared/text-search'
import { searchByWords } from '../../../shared/word-search'
import { orderByHeading } from './action-order'
import { commitWordRows } from './commit-word-rows'
import { commandRows, namedRows, startsAWord, typedTextRows } from './named-rows'
import { runsOption } from './option-words'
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
        const listed = actions.filter((action) => !action.unlisted)
        return { actions: orderByHeading(listed), matchMode: 'words', highlightQuery: '' }
    }
    const isGitCommand = tokens.length > 1 && tokens[0].toLowerCase() === 'git'
    const typed = isGitCommand ? tokens.slice(1) : tokens
    const options = typed.filter((token) => token.startsWith('-'))
    const words = typed.filter((token) => !token.startsWith('-')).join(' ')
    const isLastTokenOpen = !/\s$/.test(query)

    const runsOptions = (action: SearchAction): boolean =>
        options.every((option) => {
            const isStillTyped =
                option === '-' || option === '--' || (isLastTokenOpen && option === typed.at(-1))
            return runsOption(action, option, isStillTyped)
        })
    const eligible = actions.filter((action) => !action.unlisted && runsOptions(action))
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

    const lowerCaseWords = words
        .toLowerCase()
        .split(' ')
        .filter((word) => word !== '')
    const first = [
        ...typedTextRows(actions, tokens, typed),
        ...commandRows(actions, typed.join(' ').toLowerCase())
    ]
    const named = namedRows(actions, lowerCaseWords, runsOptions)
    const commits = commitWordRows(actions, typed, runsOptions)
    if (first.length + named.length + commits.length === 0)
        return { actions: matched, matchMode, highlightQuery: words }

    const plain = matchMode === 'fuzzy' ? [] : matched
    // Rows that show every word, or run the typed git command, go above the choices.
    const typedCommand = tokens.join(' ').toLowerCase()
    const isShown = (action: SearchAction): boolean =>
        lowerCaseWords.every((word) =>
            // A commit step needs whole words, so "fix" lists the branch before Fixup commit for….
            action.commitPicker
                ? action.label.toLowerCase().split(' ').includes(word)
                : startsAWord(action.label.toLowerCase(), word)
        ) ||
        (isGitCommand && phraseRank(action, typedCommand) < 2)
    const rows = [
        ...first,
        ...plain.filter(isShown),
        ...named,
        ...commits,
        ...plain.filter((action) => !isShown(action))
    ]
    const unique = rows.filter((row, index) => rows.findIndex((other) => other.id === row.id) === index)
    return { actions: unique, matchMode: 'words', highlightQuery: words }
}

/** The choices of a row that match what was typed, by the name each one shows. */
export function matchChoices(step: SearchAction, query: string): ActionMatches {
    const { items, matchMode } = searchByWords(step.choices ?? [], query, ({ label }) => ({
        visible: [label]
    }))
    const branchHeading = query.trim() === '' ? 'Branches' : 'Matching'
    const heading = step.choicesAreBranches ? branchHeading : ''
    return { actions: items.map((item) => ({ ...item, heading })), matchMode, highlightQuery: query }
}

/** The rows under their headings, in the order each heading first appears. */
export function groupByHeading(actions: readonly SearchAction[]): ActionGroup[] {
    const groups = new Map<string, SearchAction[]>()
    for (const action of actions) {
        groups.set(action.heading, [...(groups.get(action.heading) ?? []), action])
    }
    return [...groups].map(([value, items]) => ({ value, items }))
}
