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
    // The Editor setting's choices are the editors found on this computer.
    [Key in SettingsPageKey]: Settings[Key] extends string ? Exclude<Key, 'editor'> : never
}[SettingsPageKey]

/** The settings that are on or off. */
export type SwitchSettingKey = {
    [Key in SettingsPageKey]: Settings[Key] extends boolean ? Key : never
}[SettingsPageKey]

export interface SettingText {
    label: string
    description?: string
    choices?: readonly { value: string; label: string }[]
    /** Words that also find the setting in the search box. They are never shown. */
    searchWords?: readonly string[]
}

// A setting that isn't on or off is a dropdown unless it has its own control, so leaving out its choices is a type
// error.
type TextOf<Key extends SettingsPageKey> = Settings[Key] extends boolean
    ? SettingText
    : Key extends 'remoteUrlRules' | 'editor'
      ? SettingText
      : SettingText & Required<Pick<SettingText, 'choices'>>

export const SETTING_TEXT = {
    theme: {
        label: 'Theme',
        searchWords: ['dark mode', 'light mode', 'night mode', 'appearance', 'colors', 'color scheme'],
        choices: [
            { value: 'system', label: 'Match the system' },
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' }
        ]
    },
    startupPlace: {
        label: 'On startup',
        searchWords: ['launch', 'boot', 'reopen'],
        choices: [
            { value: 'last-repository', label: 'Open the last repository' },
            { value: 'welcome', label: 'Show the welcome screen' }
        ]
    },
    editorRecents: {
        label: 'Repositories from other apps',
        searchWords: ['other editors', 'ide', 'recent projects'],
        description:
            'Shows an "Open from another app" menu with the repositories you recently opened in VS Code, Visual Studio, Android Studio, GitHub Desktop and other apps.'
    },
    wordExplanations: {
        label: 'Explain git words on hover',
        searchWords: ['tooltips', 'help', 'glossary', 'definitions', 'beginner', 'jargon', 'terminology'],
        description: 'Explains words like Staged and HEAD when you hover over them.'
    },
    commandCard: {
        label: 'Command card at each button',
        searchWords: ['tooltips', 'preview'],
        description: 'Shows the command and what it does when you hover over a button.'
    },
    commandBar: {
        label: 'Command bar at the bottom',
        searchWords: ['terminal', 'console', 'cli', 'status bar'],
        description:
            'Shows the last command you ran, the command for the button you hover over, and your command history.'
    },
    fileListStyle: {
        label: 'Changed files',
        searchWords: ['staging area', 'modified files', 'index'],
        choices: [
            { value: 'two-lists', label: 'Two lists, unstaged and staged' },
            { value: 'checkboxes', label: 'One list with checkboxes' }
        ]
    },
    summaryLimit: {
        label: 'Warn when the summary is longer than',
        searchWords: ['commit message length', 'subject line', 'title', 'character limit'],
        choices: [
            { value: 'off', label: 'Never' },
            { value: '50', label: '50 characters' },
            { value: '72', label: '72 characters' }
        ]
    },
    conflictLayout: {
        label: 'Files with conflicts',
        searchWords: ['merge conflicts', 'resolve', '3-way merge editor'],
        choices: [
            { value: 'blocks', label: 'Each conflict in place in the file' },
            { value: 'three-panes', label: 'Three panes: ours, result and theirs' }
        ]
    },
    logStyle: {
        label: 'Commit log',
        searchWords: ['tree', 'timeline'],
        choices: [
            { value: 'graph', label: 'With the branch graph' },
            { value: 'plain', label: 'Without the graph' }
        ]
    },
    graphLineShape: {
        label: 'Graph lines',
        searchWords: ['branch lines', 'curved', 'bends'],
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
        searchWords: ['density', 'width', 'lanes', 'padding'],
        choices: [
            { value: 'compact', label: 'Compact' },
            { value: 'normal', label: 'Normal' },
            { value: 'roomy', label: 'Roomy' }
        ]
    },
    commitDetailPlace: {
        label: 'Selected commit',
        searchWords: ['details panel', 'position', 'layout', 'diff pane'],
        choices: [
            { value: 'under', label: 'Under the log' },
            { value: 'right', label: 'Right of the log' }
        ]
    },
    comparedCommitsStyle: {
        label: 'Compared commits',
        searchWords: ['compare branches', 'ahead', 'behind', 'diverged'],
        choices: [
            { value: 'two-tabs', label: 'Two tabs, one for each branch' },
            { value: 'one-list', label: 'One list with ← and → marks' }
        ]
    },
    branchListStyle: {
        label: 'Branch list',
        searchWords: ['folders', 'tree', 'nested', 'slash'],
        choices: [
            { value: 'one-list', label: 'One list' },
            { value: 'grouped', label: 'Grouped by the part before /' }
        ]
    },
    branchOrder: {
        label: 'Branch order',
        searchWords: ['sort branches', 'sorting', 'alphabetical', 'recent'],
        choices: [
            { value: 'current-first', label: 'Current branch first, then by name' },
            { value: 'name', label: 'By name' },
            { value: 'newest-commit', label: 'Newest commit first' }
        ]
    },
    squashMessage: {
        label: 'Message after a squash',
        searchWords: ['combine commits', 'squash merge'],
        choices: [
            { value: 'commit-subjects', label: 'Branch name, then a list of its commit subjects' },
            { value: 'git', label: "Git's squash message, with each commit in full" }
        ]
    },
    rebaseListOrder: {
        label: 'Order in the rebase list',
        searchWords: ['interactive', 'sort commits', 'reverse'],
        choices: [
            { value: 'newest-first', label: 'Newest first' },
            { value: 'oldest-first', label: 'Oldest first' }
        ]
    },
    commandOutput: {
        label: 'Show command output',
        searchWords: ['rebase', 'logs', 'verbose'],
        choices: [
            { value: 'on-failure', label: 'When a command fails' },
            { value: 'while-running', label: 'While it runs' },
            { value: 'when-asked', label: 'Only when asked' }
        ]
    },
    commandNotifications: {
        label: 'Notify when commands end',
        searchWords: ['alerts', 'toast', 'finished', 'done'],
        description:
            "A system notification when a command you typed or a rebase's commands end, while GitLantern isn't focused."
    },
    askBeforeTypedCommands: {
        label: "Ask before commands that Undo can't take back",
        description: 'Git commands you type in Search commands, and other programs they start.',
        searchWords: ['confirm', 'warning', 'dangerous', 'force push']
    },
    stashListStyle: {
        label: 'Stash list',
        searchWords: ['shelve', 'saved changes'],
        choices: [
            { value: 'one-list', label: 'One list' },
            { value: 'grouped', label: 'Grouped by the branch the stash was made on' }
        ]
    },
    stashUntrackedFiles: {
        label: 'Tick untracked files in a new stash',
        searchWords: ['include new files', 'shelve']
    },
    restageStashedChanges: {
        label: 'Pop and Apply restage what was staged',
        searchWords: ['restore', 'unstash', 'staging area'],
        description: "Restages anyway if git's stash.index setting is true."
    },
    remoteUrlStyle: {
        label: 'Remote URLs',
        searchWords: ['address', 'links', 'origin'],
        choices: [
            { value: 'short', label: 'Short, like GitHub · gitlantern' },
            { value: 'whole', label: 'The whole URL' }
        ]
    },
    remoteUrlRules: {
        label: 'URL rules',
        searchWords: ['gitlab', 'bitbucket', 'self-hosted', 'enterprise', 'custom hosts', 'domains'],
        description:
            'Teach GitLantern to read URLs from other sites. Rules are tried in order, before the sites GitLantern already knows.'
    },
    autoFetchInterval: {
        label: 'Fetch automatically',
        searchWords: ['background', 'download', 'polling'],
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
        label: 'Only while GitLantern is focused',
        searchWords: ['active window', 'foreground']
    },
    refreshTrigger: {
        label: 'Refresh automatically',
        searchWords: ['reload', 'file watcher', 'rescan'],
        description: 'GitLantern always refreshes after commands you run in it.',
        choices: [
            { value: 'repository-change', label: 'When the repository changes' },
            { value: 'focus', label: 'When you switch back to GitLantern' },
            { value: 'never', label: 'Never' }
        ]
    },
    refreshOnlyWhenFocused: {
        label: 'Only while GitLantern is focused',
        searchWords: ['active window', 'foreground']
    },
    pushSuccessAlert: {
        label: 'When a push finishes after you close the window',
        searchWords: ['alerts', 'notify', 'notifications', 'toast', 'upload'],
        choices: [
            { value: 'nothing', label: 'Nothing' },
            { value: 'notification', label: 'Notification' },
            { value: 'popup', label: 'Popup' }
        ]
    },
    pushFailureAlert: {
        label: 'If the push fails',
        searchWords: ['alerts', 'error', 'rejected'],
        choices: [
            { value: 'notification', label: 'Notification' },
            { value: 'popup', label: 'Popup' }
        ]
    },
    autoUpdate: {
        label: 'Update automatically',
        searchWords: ['upgrade', 'latest version'],
        description: 'Downloads new versions and installs them when you quit.'
    },
    editor: {
        label: 'Editor',
        description: 'The Repository menu opens repositories in this editor.',
        searchWords: ['vs code', 'ide', 'text editor', 'external program']
    },
    gitSource: {
        label: 'Git to use',
        searchWords: ['git version', 'executable', 'git path', 'bundled', 'system git', 'install location'],
        choices: [
            { value: 'included', label: 'Included with GitLantern' },
            { value: 'installed', label: 'Installed on this computer' }
        ]
    }
} as const satisfies { [Key in SettingsPageKey]: TextOf<Key> }
