import { describe, expect, it } from 'vitest'
import { matchRanges } from './text-search'
import { searchByWords, type SearchTexts } from './word-search'

const items: SearchTexts[] = [
    { visible: ['Theme', 'Light', 'Dark'], searchWords: ['night mode'] },
    { visible: ['core.autocrlf'] },
    { visible: ['remote.<name>.url'] },
    { visible: ['A dark theme'] }
]

function firstTexts(query: string): string[] {
    return searchByWords(items, query, (item) => item).items.map((item) => item.visible[0])
}

describe('searchByWords', () => {
    it('lists every item in order for a blank query', () => {
        expect(firstTexts('  ')).toEqual(items.map((item) => item.visible[0]))
    })

    it('matches visible text anywhere, and splits words on dots', () => {
        expect(firstTexts('CRLF')).toEqual(['core.autocrlf'])
        expect(firstTexts('remote.url')).toEqual(['remote.<name>.url'])
    })

    it('matches a search phrase only from the start of a word', () => {
        expect(firstTexts('night')).toEqual(['Theme'])
        expect(firstTexts('mod dark')).toEqual(['Theme'])
        expect(searchByWords(items, 'ight', (item) => item).items).toEqual([items[0]])
        expect(searchByWords([{ visible: ['x'], searchWords: ['night'] }], 'ight', (item) => item)).toEqual({
            items: [],
            matchMode: 'fuzzy'
        })
    })

    it('matches a hyphenated word typed with hyphens or spaces', () => {
        const hyphenated = [
            { visible: ['Check certificates'], searchWords: ['self-signed'] },
            { visible: ['fetch.prune'] }
        ]
        for (const query of ['self-signed', 'self signed', 'signed']) {
            expect(searchByWords(hyphenated, query, (item) => item).items).toEqual([hyphenated[0]])
        }
        expect(searchByWords(hyphenated, '--prune', (item) => item).items).toEqual([hyphenated[1]])
    })

    it('ranks the whole query first, then visible words, then search words', () => {
        const ranked = [
            { visible: ['mode'], searchWords: ['dark'] },
            { visible: ['mode that is dark'] },
            { visible: ['a dark mode'] }
        ]
        expect(searchByWords(ranked, 'dark mode', (item) => item).items).toEqual([
            ranked[2],
            ranked[1],
            ranked[0]
        ])
    })

    it('falls back to loose matching of visible text only', () => {
        const result = searchByWords(items, 'autcrlf', (item) => item)
        expect(result.matchMode).toBe('fuzzy')
        expect(result.items).toContain(items[1])
        expect(searchByWords(items, 'nigth', (item) => item).items).not.toContain(items[0])
    })

    it('does not match everything for a query of dots', () => {
        expect(firstTexts('.')).toEqual(['core.autocrlf', 'remote.<name>.url'])
    })
})

describe('matchRanges of words', () => {
    it('marks the whole query where the text has it', () => {
        expect(matchRanges('dark, a dark mode', 'dark mode', 'words')).toEqual([[8, 16]])
    })

    it('marks each word, merging overlaps', () => {
        expect(matchRanges('mode: dark', 'dark mode', 'words')).toEqual([
            [0, 3],
            [6, 9]
        ])
        expect(matchRanges('abcd', 'bcd abc', 'words')).toEqual([[0, 3]])
    })

    it('marks nothing for a text without the words', () => {
        expect(matchRanges('Light', 'night', 'words')).toEqual([])
    })
})

describe('searchByWords word starts', () => {
    it('ranks a match at the start of a word above one in the middle of a word', () => {
        const rows = [{ visible: ['Stage all'] }, { visible: ['New tag…'] }]
        expect(searchByWords(rows, 'tag', (item) => item).items).toEqual([rows[1], rows[0]])
    })
})
