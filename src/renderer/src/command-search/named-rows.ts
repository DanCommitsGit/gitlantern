import type { ChoiceAction, SearchAction } from './search-action'

const MAXIMUM_ROWS_PER_ACTION = 8

const WORD_CHARACTER = /[\p{L}\p{N}]/u

// Whether `part` is in `text` at the start of a word. Both are in lower case.
export function startsAWord(text: string, part: string): boolean {
    for (let position = text.indexOf(part); position !== -1; position = text.indexOf(part, position + 1)) {
        if (position === 0 || !WORD_CHARACTER.test(text.charAt(position - 1))) return true
    }
    return false
}

// Whether the words name the choice and, apart from a choice listed for its name alone, its action as well.
function isNamed(action: SearchAction, choice: ChoiceAction, words: readonly string[]): boolean {
    const names = choice.names.map((name) => name.toLowerCase())
    const actionTexts = [action.label, ...(action.searchWords ?? []), action.contextName ?? ''].map((text) =>
        text.toLowerCase()
    )
    const contextName = action.contextName?.toLowerCase()
    const kinds = words.map((word) => {
        const isName = names.some((name) => startsAWord(name, word))
        const isActionWord = actionTexts.some((text) => startsAWord(text, word))
        return { isName, isActionWord, isOwnActionWord: isActionWord && word !== contextName }
    })
    if (!kinds.every((kind) => kind.isName || kind.isActionWord)) return false
    if (action.isDefaultForName) return kinds.some((kind) => kind.isName)
    return kinds.some(
        (actionKind, actionIndex) =>
            actionKind.isOwnActionWord &&
            kinds.some((nameKind, nameIndex) => nameKind.isName && nameIndex !== actionIndex)
    )
}

const listedRow = (choice: ChoiceAction): SearchAction => ({ ...choice, label: choice.directLabel })

/**
 * The finished rows for the choices that the typed words name, at most MAXIMUM_ROWS_PER_ACTION for each action.
 * Choices whose whole name was typed come first.
 */
export function namedRows(
    actions: readonly SearchAction[],
    words: readonly string[],
    runsOptions: (action: SearchAction) => boolean
): SearchAction[] {
    if (words.length === 0) return []
    const isWholeName = (choice: ChoiceAction): boolean =>
        choice.names.some((name) => words.includes(name.toLowerCase()))
    return actions
        .filter((action) => action.choices && runsOptions(action))
        .flatMap((action) =>
            (action.choices ?? [])
                .filter((choice) => isNamed(action, choice, words))
                .toSorted((first, second) => Number(isWholeName(second)) - Number(isWholeName(first)))
                .slice(0, MAXIMUM_ROWS_PER_ACTION)
        )
        .toSorted((first, second) => Number(isWholeName(second)) - Number(isWholeName(first)))
        .map(listedRow)
}

/** The rows of choices that the typed command means without naming them. */
export function commandRows(actions: readonly SearchAction[], command: string): SearchAction[] {
    return actions
        .flatMap((action) => action.choices ?? [])
        .filter((choice) => choice.commandsWithoutName?.includes(command))
        .map(listedRow)
}

/** The rows made from the text typed after a command such as "new branch". */
export function typedTextRows(
    actions: readonly SearchAction[],
    tokens: readonly string[],
    // The tokens without a leading "git". A command that starts with "git" is compared with all the tokens instead.
    typed: readonly string[]
): SearchAction[] {
    return actions.flatMap(({ typedText }) => {
        if (!typedText) return []
        const command = typedText.commands.find((candidate) => {
            const words = candidate.split(' ')
            const compared = words[0] === 'git' ? tokens : typed
            return (
                compared.length === words.length + 1 &&
                words.every((word, index) => compared[index].toLowerCase() === word)
            )
        })
        if (command === undefined) return []
        const row = typedText.rowFor(tokens[tokens.length - 1])
        return row ? [row] : []
    })
}
