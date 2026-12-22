import { describe, expect, it } from 'vitest'
import { queryWords } from '../../../shared/text-search'
import { COMMON_SETTINGS } from './common-settings'
import { SETTING_NAMES } from './setting-names'
import { SECTION_SEARCH_WORDS, SETTING_SEARCH_WORDS } from './setting-search-words'

const namedSettings: readonly (readonly [key: string, plainName: string])[] = [
    ...Object.entries(SETTING_NAMES),
    ...COMMON_SETTINGS.map(({ key, label }) => [key, label] as const)
]

const keys = namedSettings.map(([key]) => key)

function sectionOf(key: string): string {
    return key.split('.')[0]!
}

/** Whether every word of the phrase is already in the key or plain name, which are searched too. */
function isFoundByVisibleText(phrase: string, key: string, plainName: string): boolean {
    const visibleText = `${key} ${plainName}`.toLowerCase()
    return queryWords(phrase).every((word) => visibleText.includes(word))
}

describe('SETTING_SEARCH_WORDS', () => {
    it('has at least one word for every named setting', () => {
        expect(keys.filter((key) => !SETTING_SEARCH_WORDS[key]?.length)).toEqual([])
    })

    it('has no key that is not a named setting', () => {
        expect(Object.keys(SETTING_SEARCH_WORDS).filter((key) => !keys.includes(key))).toEqual([])
    })

    it("has no phrase that the setting's key and plain name already match", () => {
        const redundantPhrases = namedSettings.flatMap(([key, plainName]) =>
            (SETTING_SEARCH_WORDS[key] ?? [])
                .filter((phrase) => isFoundByVisibleText(phrase, key, plainName))
                .map((phrase) => `${key}: ${phrase}`)
        )

        expect(redundantPhrases).toEqual([])
    })

    it("lists no phrase twice for a setting, counting its section's words", () => {
        const repeatedPhrases = keys.flatMap((key) => {
            const phrases = [
                ...(SECTION_SEARCH_WORDS[sectionOf(key)] ?? []),
                ...(SETTING_SEARCH_WORDS[key] ?? [])
            ].map((phrase) => phrase.toLowerCase())

            return phrases
                .filter((phrase, index) => phrases.indexOf(phrase) !== index)
                .map((phrase) => `${key}: ${phrase}`)
        })

        expect(repeatedPhrases).toEqual([])
    })
})

describe('SECTION_SEARCH_WORDS', () => {
    it('names only sections that have settings', () => {
        const sections = new Set(keys.map(sectionOf))

        expect(Object.keys(SECTION_SEARCH_WORDS).filter((name) => !sections.has(name))).toEqual([])
    })

    it('has no phrase that every setting of the section already matches', () => {
        const redundantPhrases = Object.entries(SECTION_SEARCH_WORDS).flatMap(([section, phrases]) => {
            const settings = namedSettings.filter(([key]) => sectionOf(key) === section)

            return phrases
                .filter((phrase) =>
                    settings.every(([key, plainName]) => isFoundByVisibleText(phrase, key, plainName))
                )
                .map((phrase) => `${section}: ${phrase}`)
        })

        expect(redundantPhrases).toEqual([])
    })
})
