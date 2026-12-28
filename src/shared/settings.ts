import type { EditorId } from './editor-recents'

export const FILE_LIST_STYLES = ['two-lists', 'checkboxes'] as const

export type FileListStyle = (typeof FILE_LIST_STYLES)[number]

export const CONFLICT_LAYOUTS = ['blocks', 'three-panes'] as const

export type ConflictLayout = (typeof CONFLICT_LAYOUTS)[number]

export const LOG_STYLES = ['graph', 'plain'] as const

export type LogStyle = (typeof LOG_STYLES)[number]

/** From square corners to the curviest, in the order the slider shows them. */
export const GRAPH_LINE_SHAPES = [
    'square-corners',
    'rounded-corners',
    'soft-corners',
    'straight',
    'gentle-curves',
    'curves',
    'full-curves',
    'deep-curves'
] as const

export type GraphLineShape = (typeof GRAPH_LINE_SHAPES)[number]

export const GRAPH_SPACINGS = ['compact', 'normal', 'roomy'] as const

export type GraphSpacing = (typeof GRAPH_SPACINGS)[number]

export const COMMIT_DETAIL_PLACES = ['under', 'right'] as const

export type CommitDetailPlace = (typeof COMMIT_DETAIL_PLACES)[number]

export const COMPARED_COMMITS_STYLES = ['two-tabs', 'one-list'] as const

export type ComparedCommitsStyle = (typeof COMPARED_COMMITS_STYLES)[number]

export const BRANCH_LIST_STYLES = ['one-list', 'grouped'] as const

export type BranchListStyle = (typeof BRANCH_LIST_STYLES)[number]

export const STASH_LIST_STYLES = ['one-list', 'grouped'] as const

export type StashListStyle = (typeof STASH_LIST_STYLES)[number]

export const BRANCH_ORDERS = ['current-first', 'name', 'newest-commit'] as const

export type BranchOrder = (typeof BRANCH_ORDERS)[number]

export const SQUASH_MESSAGES = ['commit-subjects', 'git'] as const

export type SquashMessage = (typeof SQUASH_MESSAGES)[number]

export const REBASE_LIST_ORDERS = ['newest-first', 'oldest-first'] as const

export type RebaseListOrder = (typeof REBASE_LIST_ORDERS)[number]

export const DIFF_VIEW_MODES = ['unified', 'split', 'words'] as const

export type DiffViewMode = (typeof DIFF_VIEW_MODES)[number]

export const STARTUP_PLACES = ['last-repository', 'welcome'] as const

export type StartupPlace = (typeof STARTUP_PLACES)[number]

export const GIT_SOURCES = ['included', 'installed'] as const

export type GitSource = (typeof GIT_SOURCES)[number]

export const REFRESH_TRIGGERS = ['repository-change', 'focus', 'never'] as const

export type RefreshTrigger = (typeof REFRESH_TRIGGERS)[number]

export const SUMMARY_LIMITS = ['off', '50', '72'] as const

export type SummaryLimit = (typeof SUMMARY_LIMITS)[number]

/** In minutes. */
export const AUTO_FETCH_INTERVALS = ['never', '2', '5', '15', '30', '60'] as const

export type AutoFetchInterval = (typeof AUTO_FETCH_INTERVALS)[number]

/** When the output of a rebase's command opens by itself. */
export const COMMAND_OUTPUT_SETTINGS = ['on-failure', 'while-running', 'when-asked'] as const

export type CommandOutputSetting = (typeof COMMAND_OUTPUT_SETTINGS)[number]

export const PUSH_SUCCESS_ALERTS = ['nothing', 'notification', 'popup'] as const

export type PushSuccessAlert = (typeof PUSH_SUCCESS_ALERTS)[number]

export const PUSH_FAILURE_ALERTS = ['notification', 'popup'] as const

export type PushFailureAlert = (typeof PUSH_FAILURE_ALERTS)[number]

export const REMOTE_URL_STYLES = ['short', 'whole'] as const

export type RemoteUrlStyle = (typeof REMOTE_URL_STYLES)[number]

/** Tells GitLantern how to read a remote URL: `expression` names its parts with (?<owner>…) and (?<repo>…). */
export interface RemoteUrlRule {
    /** Shown for the site, as in "Work · repo". */
    name: string
    expression: string
    /** The repository's web address with {owner} and {repo} in it, when it differs from what the remote URL gives. */
    webPage?: string
}

/** The narrowest and widest the sidebar and the file or commit list can be dragged, in pixels. */
export const PANEL_WIDTH_LIMITS = {
    sidebarWidth: { min: 180, max: 400 },
    listWidth: { min: 240, max: 560 }
} as const

export const THEMES = ['system', 'light', 'dark'] as const

export type Theme = (typeof THEMES)[number]

export interface Settings {
    theme: Theme
    startupPlace: StartupPlace
    editorRecents: boolean
    /** The id of the chosen editor, or '' when none was chosen. */
    editor: string
    /** Editors whose recent repositories aren't listed even while editorRecents is on. */
    hiddenEditors: EditorId[]
    wordExplanations: boolean
    commandCard: boolean
    commandBar: boolean
    diffViewMode: DiffViewMode
    ignoreWhitespace: boolean
    showWholeFile: boolean
    wrapDiffLines: boolean
    fileListStyle: FileListStyle
    summaryLimit: SummaryLimit
    conflictLayout: ConflictLayout
    logStyle: LogStyle
    graphLineShape: GraphLineShape
    graphSpacing: GraphSpacing
    commitDetailPlace: CommitDetailPlace
    comparedCommitsStyle: ComparedCommitsStyle
    branchListStyle: BranchListStyle
    branchOrder: BranchOrder
    squashMessage: SquashMessage
    /** Changes only the order the interactive rebase list shows its rows in. */
    rebaseListOrder: RebaseListOrder
    commandOutput: CommandOutputSetting
    /** Whether a system notification says that typed or rebase commands ended while GitLantern wasn't focused. */
    commandNotifications: boolean
    /** Whether to ask before a typed git command that Undo can't take back, and before other programs it starts. */
    askBeforeTypedCommands: boolean
    stashListStyle: StashListStyle
    /** Whether the Stash changes dialog opens with untracked files ticked too. */
    stashUntrackedFiles: boolean
    /** Whether Pop and Apply restage what was staged. When false, git's stash.index setting still can. */
    restageStashedChanges: boolean
    remoteUrlStyle: RemoteUrlStyle
    remoteUrlRules: RemoteUrlRule[]
    autoFetchInterval: AutoFetchInterval
    autoFetchOnlyWhenFocused: boolean
    refreshTrigger: RefreshTrigger
    refreshOnlyWhenFocused: boolean
    /** How GitLantern says that a push worked after its window was closed. macOS always shows a popup. */
    pushSuccessAlert: PushSuccessAlert
    /** How GitLantern says that a push failed after its window was closed. macOS always shows a popup. */
    pushFailureAlert: PushFailureAlert
    autoUpdate: boolean
    gitSource: GitSource
    sidebarWidth: number
    listWidth: number
    /** How much height the commit log or commit list takes when commit details sit under it, from 0 to 100. */
    logHeightPercent: number
}

export type SettingKey = keyof Settings

export const DEFAULT_SETTINGS: Settings = {
    theme: 'system',
    startupPlace: 'last-repository',
    editorRecents: true,
    editor: '',
    hiddenEditors: [],
    wordExplanations: true,
    commandCard: false,
    commandBar: false,
    diffViewMode: 'unified',
    ignoreWhitespace: false,
    showWholeFile: false,
    wrapDiffLines: false,
    fileListStyle: 'two-lists',
    summaryLimit: 'off',
    conflictLayout: 'blocks',
    logStyle: 'graph',
    graphLineShape: 'rounded-corners',
    graphSpacing: 'normal',
    commitDetailPlace: 'under',
    comparedCommitsStyle: 'two-tabs',
    branchListStyle: 'one-list',
    branchOrder: 'current-first',
    squashMessage: 'commit-subjects',
    rebaseListOrder: 'newest-first',
    commandOutput: 'on-failure',
    commandNotifications: true,
    askBeforeTypedCommands: true,
    stashListStyle: 'one-list',
    stashUntrackedFiles: false,
    restageStashedChanges: false,
    remoteUrlStyle: 'short',
    remoteUrlRules: [],
    autoFetchInterval: '15',
    autoFetchOnlyWhenFocused: true,
    refreshTrigger: 'repository-change',
    refreshOnlyWhenFocused: true,
    pushSuccessAlert: 'notification',
    pushFailureAlert: 'popup',
    autoUpdate: true,
    gitSource: 'included',
    sidebarWidth: 230,
    listWidth: 320,
    logHeightPercent: 50
}
