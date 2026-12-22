import { describe, expect, it, vi } from 'vitest'
import { searchWordsOfKey } from './search-words-of-key'

vi.mock('./setting-search-words', () => ({
    SECTION_SEARCH_WORDS: { remote: ['server'] },
    SETTING_SEARCH_WORDS: { 'remote.<name>.url': ['address'], 'core.autoCRLF': ['line endings'] }
}))

describe('searchWordsOfKey', () => {
    it('gives the words of the section and the key, in any spelling of the key', () => {
        expect(searchWordsOfKey('core.autocrlf')).toEqual(['line endings'])
        expect(searchWordsOfKey('Remote.pushDefault')).toEqual(['server'])
    })

    it('gives an instance the words of its documented key', () => {
        expect(searchWordsOfKey('remote.origin.url', 'remote.<name>.url')).toEqual(['server', 'address'])
    })

    it('gives no words to an unknown key', () => {
        expect(searchWordsOfKey('mytool.setting')).toEqual([])
    })
})
