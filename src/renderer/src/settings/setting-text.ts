import type { SettingKey, Settings } from '../../../shared/settings'

/**
 * The settings with an entry on the settings page. The diff view, Ignore whitespace, Whole file and Word wrap are
 * changed on the diff itself, panel sizes by dragging the edges between panels, and the apps to leave out under
 * Repositories from other apps.
 */
export type SettingsPageKey = Exclude<
    SettingKey,
    | 'diffViewMode'
    | 'ignoreWhitespace'
    | 'showWholeFile'
    | 'wrapDiffLines'
    | 'sidebarWidth'
    | 'listWidth'
    | 'logHeightPercent'
    | 'hiddenEditors'
>

/** The settings chosen from a list of choices. */
export type ChoiceSettingKey = {
    [Key in SettingsPageKey]: Settings[Key] extends string ? Key : never
}[SettingsPageKey]

/** The settings that are on or off. */
export type SwitchSettingKey = {
    [Key in SettingsPageKey]: Settings[Key] extends boolean ? Key : never
}[SettingsPageKey]

export interface SettingText {
    label: string
    description?: string
    choices?: readonly { value: string; label: string }[]
}

export const SETTING_TEXT = {
    theme: {
        label: 'Theme',
        choices: [
            { value: 'system', label: 'Match the system' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' }
        ]
    },
    startupPlace: {
        label: 'On startup',
        choices: [
            { value: 'last-repository', label: 'Open the last repository' },
            { value: 'welcome', label: 'Show the welcome screen' }
        ]
    },
    editorRecents: {
        label: 'Repositories from other apps',
        description:
            'Shows an "Open from another app" menu with the repositories you recently opened in VS Code, Visual Studio, Android Studio, GitHub Desktop and other apps.'
    },
    wordExplanations: {
        label: 'Explain git words on hover',
        description: 'Explains words like Staged and HEAD when you hover over them.'
    },
    commandCard: {
        label: 'Command card at each button',
        description: 'Shows the command and what it does when you hover over a button.'
    },
    commandBar: {
        label: 'Command bar at the bottom',
        description:
            'Shows the last command you ran, the command for the button you hover over, and your command history.'
    },
    fileListStyle: {
        label: 'Changed files',
        choices: [
            { value: 'two-lists', label: 'Two lists, unstaged and staged' },
            { value: 'checkboxes', label: 'One list with checkboxes' }
        ]
    },
    summaryLimit: {
        label: 'Warn when the summary is longer than',
        choices: [
            { value: 'off', label: 'Never' },
            { value: '50', label: '50 characters' },
            { value: '72', label: '72 characters' }
        ]
    },
    conflictLayout: {
        label: 'Files with conflicts',
        choices: [
            { value: 'blocks', label: 'Each conflict in place in the file' },
            { value: 'three-panes', label: 'Three panes: ours, result and theirs' }
        ]
    },
    logStyle: {
        label: 'Commit log',
        choices: [
            { value: 'graph', label: 'With the branch graph' },
            { value: 'plain', label: 'Without the graph' }
        ]
    },
    graphLineShape: {
        label: 'Graph lines',
        choices: [
            { value: 'square-corners', label: 'Square corners' },
            { value: 'rounded-corners', label: 'Rounded corners' },
            { value: 'soft-corners', label: 'Soft corners' },
            { value: 'straight', label: 'Straight' },
            { value: 'gentle-curves', label: 'Gentle curves' },
            { value: 'curves', label: 'Curves' },
            { value: 'full-curves', label: 'Full curves' },
            { value: 'deep-curves', label: 'Deep curves' }
        ]
    },
    graphSpacing: {
        label: 'Graph spacing',
        choices: [
            { value: 'compact', label: 'Compact' },
            { value: 'normal', label: 'Normal' },
            { value: 'roomy', label: 'Roomy' }
        ]
    },
    commitDetailPlace: {
        label: 'Selected commit',
        choices: [
            { value: 'under', label: 'Under the log' },
            { value: 'right', label: 'Right of the log' }
        ]
    },
    comparedCommitsStyle: {
        label: 'Compared commits',
        choices: [
            { value: 'two-tabs', label: 'Two tabs, one for each branch' },
            { value: 'one-list', label: 'One list with ← and → marks' }
        ]
    },
    branchListStyle: {
        label: 'Branch list',
        choices: [
            { value: 'one-list', label: 'One list' },
            { value: 'grouped', label: 'Grouped by the part before /' }
        ]
    },
    branchOrder: {
        label: 'Branch order',
        choices: [
            { value: 'current-first', label: 'Current branch first, then by name' },
            { value: 'name', label: 'By name' },
            { value: 'newest-commit', label: 'Newest commit first' }
        ]
    },
    squashMessage: {
        label: 'Message after a squash',
        choices: [
            { value: 'commit-subjects', label: 'Branch name, then a list of its commit subjects' },
            { value: 'git', label: "Git's squash message, with each commit in full" }
        ]
    },
    rebaseListOrder: {
        label: 'Order in the rebase list',
        choices: [
            { value: 'newest-first', label: 'Newest first' },
            { value: 'oldest-first', label: 'Oldest first' }
        ]
    },
    commandOutput: {
        label: 'Show command output',
        choices: [
            { value: 'on-failure', label: 'When a command fails' },
            { value: 'while-running', label: 'While it runs' },
            { value: 'when-asked', label: 'Only when asked' }
        ]
    },
    commandNotifications: {
        label: 'Notify when commands end',
        description: "A system notification when a rebase's commands end, while GitLantern isn't focused."
    },
    stashListStyle: {
        label: 'Stash list',
        choices: [
            { value: 'one-list', label: 'One list' },
            { value: 'grouped', label: 'Grouped by the branch the stash was made on' }
        ]
    },
    stashUntrackedFiles: {
        label: 'Tick untracked files in a new stash'
    },
    restageStashedChanges: {
        label: 'Pop and Apply restage what was staged',
        description: "Restages anyway if git's stash.index setting is true."
    },
    remoteUrlStyle: {
        label: 'Remote URLs',
        choices: [
            { value: 'short', label: 'Short, like GitHub · gitlantern' },
            { value: 'whole', label: 'The whole URL' }
        ]
    },
    remoteUrlRules: {
        label: 'URL rules',
        description:
            'Teach GitLantern to read URLs from other sites. Rules are tried in order, before the sites GitLantern already knows.'
    },
    autoFetchInterval: {
        label: 'Fetch automatically',
        choices: [
            { value: 'never', label: 'Never' },
            { value: '2', label: 'Every 2 minutes' },
            { value: '5', label: 'Every 5 minutes' },
            { value: '15', label: 'Every 15 minutes' },
            { value: '30', label: 'Every 30 minutes' },
            { value: '60', label: 'Every hour' }
        ]
    },
    autoFetchOnlyWhenFocused: {
        label: 'Only while GitLantern is focused'
    },
    refreshTrigger: {
        label: 'Refresh automatically',
        description: 'GitLantern always refreshes after commands you run in it.',
        choices: [
            { value: 'repository-change', label: 'When the repository changes' },
            { value: 'focus', label: 'When you switch back to GitLantern' },
            { value: 'never', label: 'Never' }
        ]
    },
    refreshOnlyWhenFocused: {
        label: 'Only while GitLantern is focused'
    },
    pushSuccessAlert: {
        label: 'When a push finishes after you close the window',
        choices: [
            { value: 'nothing', label: 'Nothing' },
            { value: 'notification', label: 'Notification' },
            { value: 'popup', label: 'Popup' }
        ]
    },
    pushFailureAlert: {
        label: 'If the push fails',
        choices: [
            { value: 'notification', label: 'Notification' },
            { value: 'popup', label: 'Popup' }
        ]
    },
    autoUpdate: {
        label: 'Update automatically',
        description: 'Downloads new versions and installs them when you quit.'
    },
    gitSource: {
        label: 'Git to use',
        choices: [
            { value: 'included', label: 'Included with GitLantern' },
            { value: 'installed', label: 'Installed on this computer' }
        ]
    }
} as const satisfies Record<SettingsPageKey, SettingText>
