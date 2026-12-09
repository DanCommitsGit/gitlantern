import type { ComponentType } from 'react'
import {
    CommitsInOneList,
    CommitsInTwoTabs,
    ConflictBlocks,
    ConflictPanes,
    DarkTheme,
    DetailRightOfLog,
    DetailUnderLog,
    FileChecklist,
    GroupedList,
    LightTheme,
    LogWithGraph,
    LogWithoutGraph,
    OneList,
    SystemTheme,
    TwoFileLists
} from './SettingPictures'
import type { SettingsRowKey } from './settings-sections'

/** The picture for each choice of the settings shown as pictures, by the choice's value. */
export const SETTING_PICTURES: Partial<Record<SettingsRowKey, Record<string, ComponentType>>> = {
    theme: { system: SystemTheme, light: LightTheme, dark: DarkTheme },
    fileListStyle: { 'two-lists': TwoFileLists, checkboxes: FileChecklist },
    conflictLayout: { blocks: ConflictBlocks, 'three-panes': ConflictPanes },
    logStyle: { graph: LogWithGraph, plain: LogWithoutGraph },
    commitDetailPlace: { under: DetailUnderLog, right: DetailRightOfLog },
    comparedCommitsStyle: { 'two-tabs': CommitsInTwoTabs, 'one-list': CommitsInOneList },
    branchListStyle: { 'one-list': OneList, grouped: GroupedList },
    stashListStyle: { 'one-list': OneList, grouped: GroupedList }
}
