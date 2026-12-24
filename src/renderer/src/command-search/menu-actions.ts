import { searchableMenuItems, type MenuCommand } from '../../../shared/app-menus'
import type { CommandPreview } from '../command-preview'
import type { SearchAction } from './search-action'

interface MenuCommandDetails {
    explanation: string
    // git commands that also find the item.
    gitCommands?: readonly string[]
}

const COMMAND_DETAILS: Record<MenuCommand, MenuCommandDetails> = {
    switchRepository: { explanation: 'Opens the list of your repositories' },
    closeRepository: { explanation: 'Closes this repository and shows the welcome screen' },
    settings: { explanation: 'Changes how GitLantern looks and works' },
    searchCommands: { explanation: 'Searches what you can do' },
    showChanges: { explanation: 'Shows the files you changed', gitCommands: ['git status'] },
    showHistory: { explanation: 'Shows the commits', gitCommands: ['git log'] },
    showReflog: { explanation: 'Shows where HEAD and branches have been, to get lost commits back' },
    fetch: { explanation: 'Downloads new commits and changes no files', gitCommands: ['git fetch --all'] },
    pull: { explanation: 'Brings new commits from the remote into this branch' },
    push: { explanation: 'Uploads your new commits to the remote' },
    switchBranch: {
        explanation: 'Opens the list of branches to switch to',
        gitCommands: ['git checkout', 'git switch']
    },
    newBranch: { explanation: 'Opens the list of branches to create a new one' },
    newTag: { explanation: 'Names the current commit, such as for a release' },
    interactiveRebase: {
        explanation: 'Reorders, rewords, combines or drops commits',
        gitCommands: ['git rebase -i', 'git rebase --interactive']
    },
    stash: { explanation: 'Sets your changes aside to bring back later' },
    openFolder: { explanation: "Opens the repository's folder in your file manager" },
    gitSettings: { explanation: "Changes git's configuration", gitCommands: ['git config'] },
    find: { explanation: 'Searches the commits, reflog moves or files on screen' },
    undo: { explanation: 'Takes back the last change to the repository or the typing' },
    redo: { explanation: 'Does again what Undo took back' }
}

interface MenuActionsState {
    platform: string
    runnableCommands: readonly MenuCommand[]
    previews: ReadonlyMap<MenuCommand, CommandPreview>
    runMenuItem(id: string): void
}

/** The menu bar items as rows of Search commands. */
export function menuActions({
    platform,
    runnableCommands,
    previews,
    runMenuItem
}: MenuActionsState): SearchAction[] {
    return searchableMenuItems(platform).map(
        ({ id, label, menuLabel, accelerator, command, searchWords }) => {
            const details = command === undefined ? undefined : COMMAND_DETAILS[command]
            return {
                id,
                label,
                heading: menuLabel,
                accelerator,
                searchWords: [...(searchWords ?? []), ...(details?.gitCommands ?? [])],
                preview: (command !== undefined && previews.get(command)) || null,
                explanation:
                    id === 'new-window' ? 'Opens another window on the welcome screen' : details?.explanation,
                disabled: command !== undefined && !runnableCommands.includes(command),
                onSelect: () => runMenuItem(id)
            }
        }
    )
}
