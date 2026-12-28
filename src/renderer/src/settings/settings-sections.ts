import {
    FilePen,
    GitBranch,
    Globe,
    History,
    PanelLeft,
    RefreshCw,
    SlidersHorizontal,
    SquareTerminal,
    type LucideIcon
} from 'lucide-react'
import type { SettingsPageKey } from './setting-text'

/** Settings shown inside another setting's row, only while that setting allows them. */
export const NESTED_SETTINGS = {
    autoFetchInterval: 'autoFetchOnlyWhenFocused',
    refreshTrigger: 'refreshOnlyWhenFocused',
    pushSuccessAlert: 'pushFailureAlert'
} as const satisfies Partial<Record<SettingsPageKey, SettingsPageKey>>

type NestedSettingKey = (typeof NESTED_SETTINGS)[keyof typeof NESTED_SETTINGS]

/** The settings with a row of their own. */
export type SettingsRowKey = Exclude<SettingsPageKey, NestedSettingKey>

export interface SettingsSection {
    id: string
    name: string
    group: 'App' | 'Views' | 'Git'
    icon: LucideIcon
    settings: readonly SettingsRowKey[]
}

export const SETTINGS_SECTIONS: readonly SettingsSection[] = [
    {
        id: 'general',
        name: 'General',
        group: 'App',
        icon: SlidersHorizontal,
        settings: ['theme', 'startupPlace', 'editor', 'editorRecents', 'autoUpdate']
    },
    {
        id: 'hints-and-commands',
        name: 'Hints and commands',
        group: 'App',
        icon: SquareTerminal,
        settings: ['wordExplanations', 'commandCard', 'commandBar']
    },
    {
        id: 'changes',
        name: 'Changes',
        group: 'Views',
        icon: FilePen,
        settings: [
            'fileListStyle',
            'summaryLimit',
            'conflictLayout',
            'stashUntrackedFiles',
            'restageStashedChanges'
        ]
    },
    {
        id: 'history',
        name: 'History',
        group: 'Views',
        icon: History,
        settings: ['logStyle', 'graphLineShape', 'graphSpacing', 'commitDetailPlace', 'comparedCommitsStyle']
    },
    {
        id: 'sidebar',
        name: 'Sidebar',
        group: 'Views',
        icon: PanelLeft,
        settings: ['branchListStyle', 'branchOrder', 'stashListStyle']
    },
    {
        id: 'sync',
        name: 'Sync',
        group: 'Git',
        icon: RefreshCw,
        settings: ['autoFetchInterval', 'refreshTrigger', 'pushSuccessAlert']
    },
    {
        id: 'remotes',
        name: 'Remotes',
        group: 'Git',
        icon: Globe,
        settings: ['remoteUrlStyle', 'remoteUrlRules']
    },
    {
        id: 'git',
        name: 'Git',
        group: 'Git',
        icon: GitBranch,
        settings: [
            'gitSource',
            'squashMessage',
            'rebaseListOrder',
            'commandOutput',
            'commandNotifications',
            'askBeforeTypedCommands'
        ]
    }
]

export const SETTINGS_GROUPS = ['App', 'Views', 'Git'] as const
