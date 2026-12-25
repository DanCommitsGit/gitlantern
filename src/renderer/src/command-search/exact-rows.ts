import { commitWordRows } from './commit-word-rows'
import { commandRows, typedTextRows } from './named-rows'
import type { ChoiceAction, SearchAction } from './search-action'

const MAXIMUM_ROWS = 3

/** The rows that run exactly this git command, such as Push for "git push". */
export function exactRows(actions: readonly SearchAction[], command: string): SearchAction[] {
    const tokens = command.trim().split(/\s+/)
    if (tokens.length < 2) return []
    // The rows name git in lower case, and Windows also runs GIT and git.exe.
    tokens[0] = tokens[0].toLowerCase().replace(/\.exe$/, '')
    const typed = tokens.join(' ')
    const listed = actions.filter((action) => !action.unlisted)
    const isThisCommand = (row: SearchAction): boolean =>
        row.searchWords?.includes(typed) === true || row.preview?.typedCommand === typed
    const namesThisCommand = (action: SearchAction, choice: ChoiceAction): boolean =>
        action.searchWords?.some((phrase) => choice.names.some((name) => `${phrase} ${name}` === typed)) ===
        true
    const choices = listed.flatMap((action) =>
        (action.choices ?? [])
            .filter((choice) => choice.preview?.typedCommand === typed || namesThisCommand(action, choice))
            .map((choice) => ({ ...choice, label: choice.directLabel }))
    )
    const rows = [
        ...listed.filter(isThisCommand),
        ...typedTextRows(actions, tokens, tokens.slice(1)),
        ...commandRows(actions, tokens.slice(1).join(' ')),
        ...choices,
        // Opens the commits searched for what follows the command. A flag could change what the command does.
        ...commitWordRows(listed, tokens.slice(1), () => !tokens.some((token) => token.startsWith('-')))
    ]
    return rows
        .filter((row, index) => rows.findIndex((other) => other.id === row.id) === index)
        .slice(0, MAXIMUM_ROWS)
}
