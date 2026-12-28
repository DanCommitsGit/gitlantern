import { describe, expect, it } from 'vitest'
import { DEFAULT_SETTINGS } from '../shared/settings'
import { readSettings, saveSetting } from './settings'
import { createMemorySettingsStore as createMemoryStore } from './test-settings-store'

describe('settings', () => {
    it('starts with the defaults', () => {
        expect(readSettings(createMemoryStore())).toEqual(DEFAULT_SETTINGS)
    })

    it('saves a change and returns every setting', () => {
        const store = createMemoryStore()

        expect(saveSetting(store, 'fileListStyle', 'checkboxes')).toEqual({
            ...DEFAULT_SETTINGS,
            fileListStyle: 'checkboxes'
        })
        expect(readSettings(store)).toEqual({ ...DEFAULT_SETTINGS, fileListStyle: 'checkboxes' })
    })

    it('saves URL rules', () => {
        const rules = [
            { name: 'Work', expression: '(?<repo>.+)' },
            { name: 'Home', expression: '(?<repo>.+)', webPage: 'https://example.com/{repo}' }
        ]

        expect(saveSetting(createMemoryStore(), 'remoteUrlRules', rules).remoteUrlRules).toEqual(rules)
    })

    it.each([
        ['an unknown setting', 'fontSize', true],
        ['a setting named after an object property', 'constructor', true],
        ['a key that is not a string', 1, true],
        ['a value of the wrong type', 'commandCard', 'yes'],
        ['a choice that does not exist', 'fileListStyle', 'tree'],
        ['a diff view that does not exist', 'diffViewMode', 'columns'],
        ['an ignore whitespace option that is not a boolean', 'ignoreWhitespace', 'yes'],
        ['a whole file option that is not a boolean', 'showWholeFile', 1],
        ['a word wrap option that is not a boolean', 'wrapDiffLines', 'yes'],
        ['a startup place that does not exist', 'startupPlace', 'recent'],
        ['a theme that does not exist', 'theme', 'sepia'],
        ['a git source that does not exist', 'gitSource', 'system'],
        ['a rebase list order that does not exist', 'rebaseListOrder', 'by-date'],
        ['a graph line shape given as a slider position', 'graphLineShape', 2],
        ['a graph spacing that does not exist', 'graphSpacing', 'wide'],
        ['a sidebar narrower than the limit', 'sidebarWidth', 100],
        ['a list wider than the limit', 'listWidth', 2000],
        ['a width that is not a number', 'listWidth', '320'],
        ['a log height that is not a number', 'logHeightPercent', Number.NaN],
        ['URL rules that are not a list', 'remoteUrlRules', { name: 'Work', expression: 'x' }],
        ['a URL rule without an expression', 'remoteUrlRules', [{ name: 'Work' }]],
        ['a URL rule with another field', 'remoteUrlRules', [{ name: 'Work', expression: 'x', flags: 'g' }]],
        [
            'a URL rule whose web page is not text',
            'remoteUrlRules',
            [{ name: 'a', expression: 'x', webPage: 1 }]
        ]
    ])('rejects %s', (_description, key, value) => {
        const store = createMemoryStore()

        expect(() => saveSetting(store, key, value)).toThrow(TypeError)
        expect(readSettings(store)).toEqual(DEFAULT_SETTINGS)
    })
})
