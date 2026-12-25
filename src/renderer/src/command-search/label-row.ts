import type { CommandName } from '../../../shared/typed-command/suggestion-types'
import type { SearchAction } from './search-action'

interface LabelRow {
    row: SearchAction
    // The whole label was typed, so git would only refuse the line.
    isWholeLabel: boolean
}

// Letters typed after `git ` before a row's label is looked for.
const MINIMUM_LETTERS = 2

/**
 * The app's row whose label a typed line starts, such as "Git settings…" for "git se", when the word after git is none
 * of git's commands or aliases.
 */
export function labelRow(
    actions: readonly SearchAction[],
    line: string,
    gitCommands: readonly CommandName[]
): LabelRow | null {
    const words = line.trim().toLowerCase().split(/\s+/)
    const [, word = ''] = words
    // Before the names are read, any word could be a command.
    if (gitCommands.length === 0 || gitCommands.some((command) => command.name === word)) return null
    // The line can spell git as GIT or git.exe.
    const typed = ['git', ...words.slice(1)].join(' ')
    if (typed.length < 'git '.length + MINIMUM_LETTERS) return null
    const nameOf = (action: SearchAction): string => action.label.toLowerCase().replace(/…$/, '')
    const row = actions.find((action) => !action.unlisted && nameOf(action).startsWith(typed))
    return row ? { row, isWholeLabel: nameOf(row) === typed } : null
}
