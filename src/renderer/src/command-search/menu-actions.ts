import { searchableMenuItems, type AppAction, type MenuCommand } from '../../../shared/app-menus'
import type { CommandPreview } from '../command-preview'
import type { ChoiceAction, SearchAction } from './search-action'

/** What the button behind a menu item adds to its row. */
export interface MenuDetails {
    preview?: CommandPreview
    // Added to the item's own.
    searchWords?: readonly string[]
    choices?: readonly ChoiceAction[]
    isDefaultForName?: boolean
    contextName?: string | null
    // A name that finds the row together with a word of its label, such as the remote Push sends to.
    ownName?: string | null
}

interface MenuCommandDetails {
    explanation: string
    // git commands that also find the item.
    gitCommands?: readonly string[]
}

const COMMAND_DETAILS: Record<MenuCommand, MenuCommandDetails> = {
    switchRepository: { explanation: 'Opens the list of your repositories' },
    openRepository: { explanation: 'Opens a repository folder on this computer' },
    createRepository: { explanation: 'Makes a new repository in a folder you choose' },
    cloneRepository: { explanation: 'Downloads a repository from a URL into a new folder' },
    closeRepository: { explanation: 'Closes this repository and shows the welcome screen' },
    settings: { explanation: 'Changes how GitLantern looks and works' },
    searchCommands: { explanation: 'Searches what you can do' },
    showChanges: { explanation: 'Shows the files you changed', gitCommands: ['git status'] },
    showHistory: { explanation: 'Shows the commits', gitCommands: ['git log'] },
    showReflog: { explanation: 'Shows where HEAD and branches have been, to get lost commits back' },
    commandBar: { explanation: 'Shows or hides the command bar at the bottom of the window' },
    fetch: {
        explanation: 'Downloads new commits and changes no files',
        gitCommands: ['git fetch', 'git fetch --all']
    },
    pull: { explanation: 'Brings new commits from the remote into this branch', gitCommands: ['git pull'] },
    push: { explanation: 'Uploads your new commits to the remote', gitCommands: ['git push'] },
    switchBranch: {
        explanation: 'Opens the list of branches to switch to',
        gitCommands: ['git checkout', 'git switch']
    },
    newBranch: { explanation: 'Opens the list of branches to create a new one', gitCommands: ['git branch'] },
    renameBranch: { explanation: 'Gives a branch another name' },
    deleteBranch: { explanation: 'Deletes a branch, after asking' },
    mergeBranch: { explanation: "Brings another branch's commits into the current branch" },
    squashBranch: { explanation: 'Stages everything another branch changed, for one commit' },
    rebaseBranch: { explanation: "Moves the current branch's own commits after another branch's" },
    compareBranch: { explanation: 'Shows the commits and files that differ' },
    newTag: { explanation: 'Names the current commit, such as for a release', gitCommands: ['git tag'] },
    interactiveRebase: {
        explanation: 'Reorders, rewords, combines or drops commits',
        gitCommands: ['git rebase -i', 'git rebase --interactive']
    },
    stash: { explanation: 'Sets your changes aside to bring back later', gitCommands: ['git stash'] },
    typeGitCommand: { explanation: 'Runs any git command, with suggestions while you type' },
    addRemote: { explanation: 'Connects this repository to a copy somewhere else' },
    viewOnWeb: { explanation: "Opens the repository's web page in your browser" },
    checkForUpdates: { explanation: 'Looks for a newer version of GitLantern' },
    about: { explanation: 'Shows the versions of GitLantern and git' },
    openInEditor: { explanation: "Opens the repository's folder in your editor" },
    openFolder: { explanation: "Opens the repository's folder in your file manager" },
    gitSettings: { explanation: "Changes git's configuration", gitCommands: ['git config'] },
    find: { explanation: 'Searches the commits, reflog moves or files on screen' },
    undo: { explanation: 'Takes back the last change to the repository or the typing' },
    redo: { explanation: 'Does again what Undo took back' }
}

// The explanations of the items that aren't commands, by id.
const OTHER_EXPLANATIONS: Partial<Record<string, string>> = {
    'new-window': 'Opens another window on the welcome screen',
    ...({
        'app:openGitHub': "Opens GitLantern's source code in your browser",
        'app:reportProblem': 'Starts a GitHub issue with version details filled in',
        'app:releaseNotes': 'Opens what changed in each version, in your browser',
        'app:openLogs': 'Shows the log file'
    } satisfies Record<`app:${AppAction}`, string>)
}

interface MenuActionsState {
    platform: string
    runnableCommands: readonly MenuCommand[]
    // Names the menu shows in place of items' own.
    labels: Partial<Record<MenuCommand, string>>
    details: ReadonlyMap<MenuCommand, MenuDetails>
    runMenuItem(id: string): void
}

/** The menu bar items as rows of Search commands. */
export function menuActions({
    platform,
    runnableCommands,
    labels,
    details: buttonDetails,
    runMenuItem
}: MenuActionsState): SearchAction[] {
    return searchableMenuItems(platform).map(
        ({ id, label: ownLabel, menuLabel, accelerator, command, searchWords }) => {
            const label = (command && labels[command]) ?? ownLabel
            const details = command === undefined ? undefined : COMMAND_DETAILS[command]
            const {
                preview,
                ownName,
                searchWords: buttonWords,
                ...fromButton
            } = (command !== undefined && buttonDetails.get(command)) || {}
            const row: SearchAction = {
                id,
                label,
                heading: menuLabel,
                accelerator,
                searchWords: [
                    ...(searchWords ?? []),
                    ...(details?.gitCommands ?? []),
                    ...(buttonWords ?? [])
                ],
                preview: preview ?? null,
                explanation: details?.explanation ?? OTHER_EXPLANATIONS[id],
                disabled: command !== undefined && !runnableCommands.includes(command),
                onSelect: () => runMenuItem(id),
                ...fromButton
            }
            if (ownName) row.choices = [{ ...row, directLabel: label, names: [ownName] }]
            return row
        }
    )
}
