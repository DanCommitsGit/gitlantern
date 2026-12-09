import { fuzzyFilter } from '../../../shared/text-search'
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

const searchableRows: SearchableRow[] = SETTINGS_SECTIONS.flatMap((section) =>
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

/** The setting rows matching the query, in their order on the settings pages, leaving out hiddenKeys. */
export function searchSettings(query: string, hiddenKeys: readonly SettingsRowKey[] = []): SettingMatch[] {
    if (query.trim() === '') return []
    const matches = new Set(
        fuzzyFilter(searchableRows, query, [
            { name: 'sectionName', weight: 2 },
            { name: 'settings.label', weight: 2 },
            { name: 'settings.description', weight: 1 },
            { name: 'settings.choices.label', weight: 1 }
        ])
    )
    return searchableRows
        .filter((row) => matches.has(row) && !hiddenKeys.includes(row.settingKey))
        .map(({ section, settingKey }) => ({ section, settingKey }))
}
