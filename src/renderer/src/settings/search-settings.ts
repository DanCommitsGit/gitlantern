import type { MatchMode } from '../../../shared/text-search'
import { searchByWords, type SearchTexts } from '../../../shared/word-search'
import { SETTING_TEXT, type SettingText } from './setting-text'
import {
    NESTED_SETTINGS,
    SETTINGS_SECTIONS,
    type SettingsRowKey,
    type SettingsSection
} from './settings-sections'

export interface SettingMatch {
    section: SettingsSection
    settingKey: SettingsRowKey
}

interface SearchableRow extends SettingMatch {
    sectionName: string
    // The row's setting and any setting shown inside its row.
    settings: SettingText[]
}

export const searchableRows: SearchableRow[] = SETTINGS_SECTIONS.flatMap((section) =>
    section.settings.map((settingKey) => {
        const nestedKey = (NESTED_SETTINGS as Partial<Record<SettingsRowKey, keyof typeof SETTING_TEXT>>)[
            settingKey
        ]
        return {
            section,
            settingKey,
            sectionName: section.name,
            settings:
                nestedKey === undefined
                    ? [SETTING_TEXT[settingKey]]
                    : [SETTING_TEXT[settingKey], SETTING_TEXT[nestedKey]]
        }
    })
)

export function textsOfRow({ sectionName, settings }: SearchableRow): SearchTexts {
    return {
        visible: [
            sectionName,
            ...settings.flatMap(({ label, description, choices = [] }) => [
                label,
                ...(description === undefined ? [] : [description]),
                ...choices.map((choice) => choice.label)
            ])
        ],
        searchWords: settings.flatMap(({ searchWords = [] }) => searchWords)
    }
}

/** The setting rows matching the query, in their order on the settings pages, leaving out hiddenKeys. */
export function searchSettings(
    query: string,
    hiddenKeys: readonly SettingsRowKey[] = []
): { matches: SettingMatch[]; matchMode: MatchMode } {
    if (query.trim() === '') return { matches: [], matchMode: 'words' }
    const shownRows = searchableRows.filter((row) => !hiddenKeys.includes(row.settingKey))
    const { items, matchMode } = searchByWords(shownRows, query, textsOfRow)
    const matched = new Set(items)
    const matches = shownRows
        .filter((row) => matched.has(row))
        .map(({ section, settingKey }) => ({ section, settingKey }))
    return { matches, matchMode }
}
