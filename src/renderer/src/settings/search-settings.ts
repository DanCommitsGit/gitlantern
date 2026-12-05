import { fuzzyFilter } from '../../../shared/text-search'
import { SETTING_TEXT } from './setting-text'
import { SETTINGS_SECTIONS, type SettingsSection } from './settings-sections'

const searchableSections = SETTINGS_SECTIONS.map((section: SettingsSection) => ({
    section,
    name: section.name,
    settings: section.settings.map((key) => SETTING_TEXT[key])
}))

/** Sections matching the query, in their usual order. */
export function searchSettingsSections(query: string): readonly SettingsSection[] {
    if (query.trim() === '') return SETTINGS_SECTIONS
    const matches = new Set(
        fuzzyFilter(searchableSections, query, [
            { name: 'name', weight: 2 },
            { name: 'settings.label', weight: 2 },
            { name: 'settings.description', weight: 1 },
            { name: 'settings.choices.label', weight: 1 }
        ]).map((searchable) => searchable.section)
    )
    return SETTINGS_SECTIONS.filter((section) => matches.has(section))
}
