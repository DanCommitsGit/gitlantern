import type { ComponentType } from 'react'
import { AboutSettings } from './AboutSettings'
import { AppearanceSettings } from './AppearanceSettings'
import { BranchesSettings } from './BranchesSettings'
import { ChangesSettings } from './ChangesSettings'
import { GitSettings } from './GitSettings'
import { HistorySettings } from './HistorySettings'
import { HintsAndCommandsSettings } from './HintsAndCommandsSettings'
import { PullAndFetchSettings } from './PullAndFetchSettings'
import { RefreshSettings } from './RefreshSettings'
import { RemotesSettings } from './RemotesSettings'
import type { SettingsPageKey } from './setting-text'
import { StartupSettings } from './StartupSettings'
import { StashesSettings } from './StashesSettings'
import { UpdatesSettings } from './UpdatesSettings'

export interface SettingsSection {
    id: string
    name: string
    settings: readonly SettingsPageKey[]
    Panel?: ComponentType
}

export const SETTINGS_SECTIONS = [
    { id: 'startup', name: 'Startup', settings: ['startupPlace'], Panel: StartupSettings },
    { id: 'appearance', name: 'Appearance', settings: ['theme'], Panel: AppearanceSettings },
    {
        id: 'hints-and-commands',
        name: 'Hints and commands',
        settings: ['commandCard', 'commandBar'],
        Panel: HintsAndCommandsSettings
    },
    {
        id: 'changes',
        name: 'Changes',
        settings: ['fileListStyle', 'summaryLimit', 'conflictLayout'],
        Panel: ChangesSettings
    },
    {
        id: 'history',
        name: 'History',
        settings: ['logStyle', 'graphLineShape', 'graphSpacing', 'commitDetailPlace', 'comparedCommitsStyle'],
        Panel: HistorySettings
    },
    {
        id: 'branches',
        name: 'Branches',
        settings: ['branchListStyle', 'branchOrder', 'fastForwardMerges', 'squashMessage'],
        Panel: BranchesSettings
    },
    {
        id: 'remotes',
        name: 'Remotes',
        settings: ['remoteUrlStyle', 'remoteUrlRules'],
        Panel: RemotesSettings
    },
    {
        id: 'pull-and-fetch',
        name: 'Pull and fetch',
        settings: ['pullBehavior', 'autoFetchInterval', 'autoFetchOnlyWhenFocused'],
        Panel: PullAndFetchSettings
    },
    { id: 'stashes', name: 'Stashes', settings: ['stashListStyle'], Panel: StashesSettings },
    {
        id: 'refresh',
        name: 'Refresh',
        settings: ['refreshTrigger', 'refreshOnlyWhenFocused'],
        Panel: RefreshSettings
    },
    { id: 'git', name: 'Git', settings: ['gitSource'], Panel: GitSettings },
    { id: 'updates', name: 'Updates', settings: ['autoUpdate'], Panel: UpdatesSettings },
    { id: 'about', name: 'About', settings: [], Panel: AboutSettings }
] as const satisfies readonly SettingsSection[]
