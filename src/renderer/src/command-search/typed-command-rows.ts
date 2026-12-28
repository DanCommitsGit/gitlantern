import { MENU_COMMANDS } from '../../../shared/app-menus'
import { COMMAND_DESCRIPTIONS } from '../../../shared/typed-command/command-words'
import type { CommandName } from '../../../shared/typed-command/suggestion-types'
import type { SearchAction } from './search-action'

/** The row that starts a typed git command. */
export const TYPE_GIT_COMMAND_ROW: SearchAction = {
    id: 'type-git-command',
    label: MENU_COMMANDS.typeGitCommand.label,
    accelerator: MENU_COMMANDS.typeGitCommand.accelerator,
    heading: 'Repository',
    preview: null,
    explanation: 'Runs any git command, with suggestions while you type',
    searchWords: ['terminal', 'console', 'cli', 'command line'],
    fillText: 'git '
}

/** The row for one of git's commands typed by its name alone, or null when `query` names none. */
export function gitCommandRow(commands: readonly CommandName[], query: string): SearchAction | null {
    const command = commands.find((candidate) => !candidate.isAlias && candidate.name === query.trim())
    if (command === undefined) return null
    return {
        id: 'git-command',
        label: `git ${command.name}`,
        heading: '',
        preview: null,
        explanation: Object.hasOwn(COMMAND_DESCRIPTIONS, command.name)
            ? COMMAND_DESCRIPTIONS[command.name]
            : command.description,
        fillText: `git ${command.name} `
    }
}
