import { describe, expect, it } from 'vitest'
import { searchSettings } from './search-settings'
import type { SettingsRowKey } from './settings-sections'

function settingKeys(query: string, hiddenKeys: SettingsRowKey[] = []): string[] {
    return searchSettings(query, hiddenKeys).map((match) => match.settingKey)
}

describe('searchSettings', () => {
    it('lists nothing for an empty query', () => {
        expect(settingKeys('  ')).toEqual([])
    })

    it('matches a choice of a setting', () => {
        expect(settingKeys('checkboxes')).toEqual(['fileListStyle'])
    })

    it('lists every setting of a matching section', () => {
        expect(settingKeys('hints')).toEqual(['wordExplanations', 'commandCard', 'commandBar'])
    })

    it('matches a setting label despite a typo', () => {
        expect(settingKeys('comand card')).toContain('commandCard')
    })

    it('matches words late in a setting description', () => {
        expect(settingKeys('hover over')).toEqual(['wordExplanations', 'commandCard', 'commandBar'])
    })

    it('lists the row a nested setting is shown in', () => {
        expect(settingKeys('only while')).toEqual([
            'autoFetchInterval',
            'refreshTrigger',
            // Matched by their own text: "Only when asked", "While it runs" and "while GitLantern isn't focused".
            'commandOutput',
            'commandNotifications'
        ])
    })

    it('leaves out hidden settings', () => {
        expect(settingKeys('update automatically')).toContain('autoUpdate')
        expect(settingKeys('update automatically', ['autoUpdate'])).not.toContain('autoUpdate')
    })

    it('matches nothing for unrelated text', () => {
        expect(settingKeys('zqxv')).toEqual([])
    })
})
