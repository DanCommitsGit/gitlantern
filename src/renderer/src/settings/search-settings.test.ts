import { describe, expect, it } from 'vitest'
import { searchSettingsSections } from './search-settings'

function sectionNames(query: string): string[] {
    return searchSettingsSections(query).map((section) => section.name)
}

describe('searchSettingsSections', () => {
    it('lists every section for an empty query', () => {
        expect(sectionNames('  ')).toEqual([
            'Startup',
            'Appearance',
            'Hints and commands',
            'Changes',
            'History',
            'Branches',
            'Remotes',
            'Pull and fetch',
            'Stashes',
            'Refresh',
            'Git',
            'Updates',
            'About'
        ])
    })

    it('matches a choice of a setting', () => {
        expect(sectionNames('checkboxes')).toEqual(['Changes'])
    })

    it('matches a section name', () => {
        expect(sectionNames('hints')).toEqual(['Hints and commands'])
    })

    it('matches a setting label despite a typo', () => {
        expect(sectionNames('comand card')).toEqual(['Hints and commands'])
    })

    it('matches words late in a setting description', () => {
        expect(sectionNames('hover over')).toEqual(['Hints and commands'])
    })

    it('matches nothing for unrelated text', () => {
        expect(sectionNames('zqxv')).toEqual([])
    })
})
