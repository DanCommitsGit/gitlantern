import { describe, expect, it } from 'vitest'
import { searchByWords } from '../../../shared/word-search'
import { searchableRows, searchSettings, textsOfRow } from './search-settings'
import type { SettingsRowKey } from './settings-sections'

function settingKeys(query: string, hiddenKeys: SettingsRowKey[] = []): string[] {
    return searchSettings(query, hiddenKeys).matches.map((match) => match.settingKey)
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
            // Matched by the text of its choices, "While it runs" and "Only when asked".
            'commandOutput'
        ])
    })

    it('leaves out hidden settings', () => {
        expect(settingKeys('update automatically')).toContain('autoUpdate')
        expect(settingKeys('update automatically', ['autoUpdate'])).not.toContain('autoUpdate')
    })

    it.each([
        ['dark mode', ['theme']],
        ['appearance', ['theme']],
        ['night', ['theme']],
        ['terminal', ['commandBar']],
        ['tooltip', ['wordExplanations', 'commandCard']],
        ['launch', ['startupPlace']],
        ['alerts', ['pushSuccessAlert', 'commandNotifications']],
        ['upgrade', ['autoUpdate']]
    ])('finds settings by the search word %s', (query, expected) => {
        expect(settingKeys(query)).toEqual(expected)
    })

    it('matches a search word only from its start, and never loosely', () => {
        expect(settingKeys('ode')).not.toContain('theme')
        expect(settingKeys('right')).not.toContain('theme')
    })

    it('matches loosely when only a left-out setting matches by words', () => {
        expect(searchSettings('upgrade', ['autoUpdate']).matchMode).toBe('fuzzy')
    })

    it('has no search word that the visible text of the row already matches', () => {
        const redundant = searchableRows.flatMap((row) => {
            const { visible, searchWords = [] } = textsOfRow(row)
            return searchWords.filter(
                (phrase) => searchByWords([visible], phrase, () => ({ visible })).matchMode === 'words'
            )
        })
        expect(redundant).toEqual([])
    })

    it('matches nothing for unrelated text', () => {
        expect(settingKeys('zqxv')).toEqual([])
    })
})
