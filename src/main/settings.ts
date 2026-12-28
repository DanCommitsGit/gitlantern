import {
    BRANCH_LIST_STYLES,
    BRANCH_ORDERS,
    COMMIT_DETAIL_PLACES,
    COMPARED_COMMITS_STYLES,
    type BranchListStyle,
    type BranchOrder,
    DEFAULT_SETTINGS,
    DIFF_VIEW_MODES,
    CONFLICT_LAYOUTS,
    FILE_LIST_STYLES,
    GIT_SOURCES,
    GRAPH_LINE_SHAPES,
    GRAPH_SPACINGS,
    LOG_STYLES,
    PANEL_WIDTH_LIMITS,
    PUSH_FAILURE_ALERTS,
    PUSH_SUCCESS_ALERTS,
    AUTO_FETCH_INTERVALS,
    REFRESH_TRIGGERS,
    REMOTE_URL_STYLES,
    REBASE_LIST_ORDERS,
    SQUASH_MESSAGES,
    COMMAND_OUTPUT_SETTINGS,
    STARTUP_PLACES,
    STASH_LIST_STYLES,
    SUMMARY_LIMITS,
    THEMES,
    type AutoFetchInterval,
    type CommitDetailPlace,
    type ComparedCommitsStyle,
    type DiffViewMode,
    type ConflictLayout,
    type FileListStyle,
    type GitSource,
    type GraphLineShape,
    type GraphSpacing,
    type LogStyle,
    type PushFailureAlert,
    type PushSuccessAlert,
    type RefreshTrigger,
    type RemoteUrlRule,
    type RemoteUrlStyle,
    type SettingKey,
    type RebaseListOrder,
    type SquashMessage,
    type CommandOutputSetting,
    type Settings,
    type StartupPlace,
    type StashListStyle,
    type SummaryLimit,
    type Theme
} from '../shared/settings'
import { EDITOR_IDS, type EditorId } from '../shared/editor-recents'

export interface SettingsStore {
    get<Key extends SettingKey>(key: Key): Settings[Key]
    set(key: SettingKey, value: Settings[SettingKey]): void
}

// Generous limits that keep a damaged or hostile value from filling the settings file.
const MAX_REMOTE_URL_RULES = 100
const MAX_RULE_TEXT_LENGTH = 1000

function isRemoteUrlRules(value: unknown): value is RemoteUrlRule[] {
    return Array.isArray(value) && value.length <= MAX_REMOTE_URL_RULES && value.every(isRemoteUrlRule)
}

function isRemoteUrlRule(rule: unknown): boolean {
    if (typeof rule !== 'object' || rule === null) return false
    const { name, expression, webPage, ...others } = rule as Record<string, unknown>
    const texts = webPage === undefined ? [name, expression] : [name, expression, webPage]
    return (
        Object.keys(others).length === 0 &&
        texts.every((text) => typeof text === 'string' && text.length <= MAX_RULE_TEXT_LENGTH)
    )
}

function isEditorIds(value: unknown): value is EditorId[] {
    return (
        Array.isArray(value) &&
        value.length <= EDITOR_IDS.length &&
        value.every((id) => EDITOR_IDS.includes(id as EditorId))
    )
}

function isNumberFrom(min: number, max: number): (value: unknown) => value is number {
    return (value): value is number => typeof value === 'number' && value >= min && value <= max
}

export const SETTING_CHECKS: { [Key in SettingKey]: (value: unknown) => value is Settings[Key] } = {
    theme: (value): value is Theme => THEMES.includes(value as Theme),
    startupPlace: (value): value is StartupPlace => STARTUP_PLACES.includes(value as StartupPlace),
    editorRecents: (value): value is boolean => typeof value === 'boolean',
    hiddenEditors: isEditorIds,
    editor: (value): value is string => typeof value === 'string' && value.length <= 64,
    wordExplanations: (value): value is boolean => typeof value === 'boolean',
    commandCard: (value): value is boolean => typeof value === 'boolean',
    commandBar: (value): value is boolean => typeof value === 'boolean',
    diffViewMode: (value): value is DiffViewMode => DIFF_VIEW_MODES.includes(value as DiffViewMode),
    ignoreWhitespace: (value): value is boolean => typeof value === 'boolean',
    showWholeFile: (value): value is boolean => typeof value === 'boolean',
    wrapDiffLines: (value): value is boolean => typeof value === 'boolean',
    fileListStyle: (value): value is FileListStyle => FILE_LIST_STYLES.includes(value as FileListStyle),
    summaryLimit: (value): value is SummaryLimit => SUMMARY_LIMITS.includes(value as SummaryLimit),
    conflictLayout: (value): value is ConflictLayout => CONFLICT_LAYOUTS.includes(value as ConflictLayout),
    logStyle: (value): value is LogStyle => LOG_STYLES.includes(value as LogStyle),
    graphLineShape: (value): value is GraphLineShape => GRAPH_LINE_SHAPES.includes(value as GraphLineShape),
    graphSpacing: (value): value is GraphSpacing => GRAPH_SPACINGS.includes(value as GraphSpacing),
    commitDetailPlace: (value): value is CommitDetailPlace =>
        COMMIT_DETAIL_PLACES.includes(value as CommitDetailPlace),
    comparedCommitsStyle: (value): value is ComparedCommitsStyle =>
        COMPARED_COMMITS_STYLES.includes(value as ComparedCommitsStyle),
    branchListStyle: (value): value is BranchListStyle =>
        BRANCH_LIST_STYLES.includes(value as BranchListStyle),
    branchOrder: (value): value is BranchOrder => BRANCH_ORDERS.includes(value as BranchOrder),
    squashMessage: (value): value is SquashMessage => SQUASH_MESSAGES.includes(value as SquashMessage),
    rebaseListOrder: (value): value is RebaseListOrder =>
        REBASE_LIST_ORDERS.includes(value as RebaseListOrder),
    commandOutput: (value): value is CommandOutputSetting =>
        COMMAND_OUTPUT_SETTINGS.includes(value as CommandOutputSetting),
    commandNotifications: (value): value is boolean => typeof value === 'boolean',
    askBeforeTypedCommands: (value): value is boolean => typeof value === 'boolean',
    stashListStyle: (value): value is StashListStyle => STASH_LIST_STYLES.includes(value as StashListStyle),
    stashUntrackedFiles: (value): value is boolean => typeof value === 'boolean',
    restageStashedChanges: (value): value is boolean => typeof value === 'boolean',
    remoteUrlStyle: (value): value is RemoteUrlStyle => REMOTE_URL_STYLES.includes(value as RemoteUrlStyle),
    remoteUrlRules: isRemoteUrlRules,
    autoFetchInterval: (value): value is AutoFetchInterval =>
        AUTO_FETCH_INTERVALS.includes(value as AutoFetchInterval),
    autoFetchOnlyWhenFocused: (value): value is boolean => typeof value === 'boolean',
    refreshTrigger: (value): value is RefreshTrigger => REFRESH_TRIGGERS.includes(value as RefreshTrigger),
    refreshOnlyWhenFocused: (value): value is boolean => typeof value === 'boolean',
    pushSuccessAlert: (value): value is PushSuccessAlert =>
        PUSH_SUCCESS_ALERTS.includes(value as PushSuccessAlert),
    pushFailureAlert: (value): value is PushFailureAlert =>
        PUSH_FAILURE_ALERTS.includes(value as PushFailureAlert),
    autoUpdate: (value): value is boolean => typeof value === 'boolean',
    gitSource: (value): value is GitSource => GIT_SOURCES.includes(value as GitSource),
    sidebarWidth: isNumberFrom(PANEL_WIDTH_LIMITS.sidebarWidth.min, PANEL_WIDTH_LIMITS.sidebarWidth.max),
    listWidth: isNumberFrom(PANEL_WIDTH_LIMITS.listWidth.min, PANEL_WIDTH_LIMITS.listWidth.max),
    logHeightPercent: isNumberFrom(0, 100)
}

const SETTING_KEYS = Object.keys(DEFAULT_SETTINGS) as SettingKey[]

export function readSettings(store: SettingsStore): Settings {
    return Object.fromEntries(SETTING_KEYS.map((key) => [key, store.get(key)])) as unknown as Settings
}

export function saveSetting(store: SettingsStore, key: unknown, value: unknown): Settings {
    if (typeof key !== 'string' || !Object.hasOwn(SETTING_CHECKS, key)) {
        throw new TypeError('Unknown setting')
    }
    const settingKey = key as SettingKey
    const check = SETTING_CHECKS[settingKey] as (candidate: unknown) => boolean
    if (!check(value)) throw new TypeError(`Invalid value for ${key}`)

    store.set(settingKey, value as Settings[SettingKey])
    return readSettings(store)
}
