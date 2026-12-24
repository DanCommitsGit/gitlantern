import { startsAWord } from './named-rows'
import type { SearchAction } from './search-action'

// The words after the longest of `commands` that the typed tokens start with, without options.
function wordsAfterCommand(commands: readonly string[], typed: readonly string[]): string[] {
    const lengths = commands
        .map((command) => command.split(' '))
        .filter((words) => words.every((word, index) => typed[index]?.toLowerCase() === word))
        .map((words) => words.length)
    if (lengths.length === 0) return []
    return typed.slice(Math.max(...lengths)).filter((token) => !token.startsWith('-'))
}

/** The rows that open the commit picker already searched for what follows a command, as in "revert login". */
export function commitWordRows(
    actions: readonly SearchAction[],
    // The tokens without a leading "git".
    typed: readonly string[],
    runsOptions: (action: SearchAction) => boolean
): SearchAction[] {
    // A whole git command of another row, such as "git reset --soft HEAD~1", names no commit to search for.
    const command = `git ${typed.join(' ')}`.toLowerCase()
    const isWholeCommand = actions.some((action) =>
        action.searchWords?.some((phrase) => phrase.toLowerCase() === command)
    )
    if (isWholeCommand) return []
    return actions.flatMap((action) => {
        const picker = action.commitPicker
        if (!picker || !runsOptions(action)) return []
        const words = wordsAfterCommand(picker.commands, typed)
        const label = action.label.toLowerCase()
        // Words of the row's own name, as in "drop commit", aren't a search.
        if (words.every((word) => startsAWord(label, word.toLowerCase()))) return []
        const search = words.join(' ')
        return [{ ...action, label: picker.matchingLabel(search), commitSearch: search }]
    })
}
