import { EDITOR_IDS, type EditorId } from '../shared/editor-recents'
import { DEFAULT_SETTINGS, type Settings } from '../shared/settings'
import { logError } from './log'
import { createRepairedStore } from './repaired-store'
import { SETTING_CHECKS, type SettingsStore } from './settings'
import { renameStoredKey, type StoredDataChange, type StoredDataRepairs } from './stored-data'

const SETTING_REPAIRS: StoredDataRepairs<Settings> = {
    theme: (value) => (SETTING_CHECKS.theme(value) ? value : undefined),
    startupPlace: (value) => (SETTING_CHECKS.startupPlace(value) ? value : undefined),
    editorRecents: (value) => (SETTING_CHECKS.editorRecents(value) ? value : undefined),
    // Drops an editor a later version of GitLantern added, instead of the whole list.
    hiddenEditors: (value) =>
        Array.isArray(value)
            ? value.filter((id): id is EditorId => EDITOR_IDS.includes(id as EditorId))
            : undefined,
    editor: (value) => (SETTING_CHECKS.editor(value) ? value : undefined),
    wordExplanations: (value) => (SETTING_CHECKS.wordExplanations(value) ? value : undefined),
    commandCard: (value) => (SETTING_CHECKS.commandCard(value) ? value : undefined),
    commandBar: (value) => (SETTING_CHECKS.commandBar(value) ? value : undefined),
    diffViewMode: (value) => (SETTING_CHECKS.diffViewMode(value) ? value : undefined),
    ignoreWhitespace: (value) => (SETTING_CHECKS.ignoreWhitespace(value) ? value : undefined),
    showWholeFile: (value) => (SETTING_CHECKS.showWholeFile(value) ? value : undefined),
    wrapDiffLines: (value) => (SETTING_CHECKS.wrapDiffLines(value) ? value : undefined),
    fileListStyle: (value) => (SETTING_CHECKS.fileListStyle(value) ? value : undefined),
    summaryLimit: (value) => (SETTING_CHECKS.summaryLimit(value) ? value : undefined),
    conflictLayout: (value) => (SETTING_CHECKS.conflictLayout(value) ? value : undefined),
    logStyle: (value) => (SETTING_CHECKS.logStyle(value) ? value : undefined),
    graphLineShape: (value) => (SETTING_CHECKS.graphLineShape(value) ? value : undefined),
    graphSpacing: (value) => (SETTING_CHECKS.graphSpacing(value) ? value : undefined),
    commitDetailPlace: (value) => (SETTING_CHECKS.commitDetailPlace(value) ? value : undefined),
    comparedCommitsStyle: (value) => (SETTING_CHECKS.comparedCommitsStyle(value) ? value : undefined),
    branchListStyle: (value) => (SETTING_CHECKS.branchListStyle(value) ? value : undefined),
    branchOrder: (value) => (SETTING_CHECKS.branchOrder(value) ? value : undefined),
    squashMessage: (value) => (SETTING_CHECKS.squashMessage(value) ? value : undefined),
    rebaseListOrder: (value) => (SETTING_CHECKS.rebaseListOrder(value) ? value : undefined),
    commandOutput: (value) => (SETTING_CHECKS.commandOutput(value) ? value : undefined),
    commandNotifications: (value) => (SETTING_CHECKS.commandNotifications(value) ? value : undefined),
    askBeforeTypedCommands: (value) => (SETTING_CHECKS.askBeforeTypedCommands(value) ? value : undefined),
    stashListStyle: (value) => (SETTING_CHECKS.stashListStyle(value) ? value : undefined),
    stashUntrackedFiles: (value) => (SETTING_CHECKS.stashUntrackedFiles(value) ? value : undefined),
    restageStashedChanges: (value) => (SETTING_CHECKS.restageStashedChanges(value) ? value : undefined),
    remoteUrlStyle: (value) => (SETTING_CHECKS.remoteUrlStyle(value) ? value : undefined),
    remoteUrlRules: (value) => (SETTING_CHECKS.remoteUrlRules(value) ? value : undefined),
    autoFetchInterval: (value) => (SETTING_CHECKS.autoFetchInterval(value) ? value : undefined),
    autoFetchOnlyWhenFocused: (value) => (SETTING_CHECKS.autoFetchOnlyWhenFocused(value) ? value : undefined),
    refreshTrigger: (value) => (SETTING_CHECKS.refreshTrigger(value) ? value : undefined),
    refreshOnlyWhenFocused: (value) => (SETTING_CHECKS.refreshOnlyWhenFocused(value) ? value : undefined),
    pushSuccessAlert: (value) => (SETTING_CHECKS.pushSuccessAlert(value) ? value : undefined),
    pushFailureAlert: (value) => (SETTING_CHECKS.pushFailureAlert(value) ? value : undefined),
    autoUpdate: (value) => (SETTING_CHECKS.autoUpdate(value) ? value : undefined),
    gitSource: (value) => (SETTING_CHECKS.gitSource(value) ? value : undefined),
    sidebarWidth: (value) => (SETTING_CHECKS.sidebarWidth(value) ? value : undefined),
    listWidth: (value) => (SETTING_CHECKS.listWidth(value) ? value : undefined),
    logHeightPercent: (value) => (SETTING_CHECKS.logHeightPercent(value) ? value : undefined)
}

const SETTING_FORMAT_CHANGES: StoredDataChange[] = [
    (stored) => {
        renameStoredKey(stored, 'fileList', 'fileListStyle')
        renameStoredKey(stored, 'branchList', 'branchListStyle')
    }
]

// Kept apart from state.json, which holds the trust decisions.
// `onUnavailable` runs when the file can't be opened and the defaults are used instead.
export function createSettingsStore(folder?: string, onUnavailable: () => void = () => {}): SettingsStore {
    try {
        return createRepairedStore<Settings>(
            {
                name: 'settings',
                cwd: folder,
                defaults: DEFAULT_SETTINGS,
                formatChanges: SETTING_FORMAT_CHANGES
            },
            SETTING_REPAIRS
        )
    } catch (error) {
        logError('Could not open settings.json, so the defaults are used', error)
        onUnavailable()
        return {
            get: (key) => DEFAULT_SETTINGS[key],
            set: () => {
                throw new Error('settings.json could not be opened')
            }
        }
    }
}
