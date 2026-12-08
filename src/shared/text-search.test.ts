import { describe, expect, it } from 'vitest'
import { fuzzyFilter, matchRanges } from './text-search'

describe('fuzzyFilter', () => {
    const people = [
        'Ana Ruiz <ana@example.com>',
        'Daniel Ng <dan@example.com>',
        'Priya Shah <priya@example.com>'
    ]

    it('keeps every item in order for a blank query', () => {
        expect(fuzzyFilter(people, '  ')).toEqual(people)
    })

    it('matches a single character', () => {
        expect(fuzzyFilter(people, 'z')).toEqual(['Ana Ruiz <ana@example.com>'])
    })

    it('ranks matches nearer the start first', () => {
        const ranked = fuzzyFilter(['Copy', 'Paste', 'Pull', 'Push'], 'p')
        expect(ranked.at(-1)).toBe('Copy')
        expect(fuzzyFilter(['Push', 'Show history'], 'sh')).toEqual(['Show history', 'Push'])
    })

    it('ranks by the earliest match across keys', () => {
        const options = [
            { label: 'Allow empty', name: '--allow-empty' },
            { label: 'Empty message', name: '--allow-empty-message' }
        ]
        expect(fuzzyFilter(options, 'empty', ['label', 'name'])).toEqual([options[1], options[0]])
    })

    it('matches despite a typo', () => {
        expect(fuzzyFilter(people, 'Priay')).toEqual(['Priya Shah <priya@example.com>'])
    })

    it('matches object keys', () => {
        const options = [
            { label: 'Sign off', name: '--signoff' },
            { label: 'Author', name: '--author' }
        ]
        expect(fuzzyFilter(options, 'auth', ['label', 'name'])).toEqual([options[1]])
    })
})

describe('matchRanges', () => {
    it('finds every exact match, ignoring case', () => {
        expect(matchRanges('Fix the fix', 'FIX', 'exact')).toEqual([
            [0, 2],
            [8, 10]
        ])
    })

    it('finds a prefix match only at the start', () => {
        expect(matchRanges('ab12ab', 'ab', 'prefix')).toEqual([[0, 1]])
        expect(matchRanges('12ab', 'ab', 'prefix')).toEqual([])
    })

    it('returns fuzzy matches in order without overlaps', () => {
        const ranges = matchRanges('Hints and commands', 'comand', 'fuzzy')

        expect(ranges.length).toBeGreaterThan(0)
        for (let index = 1; index < ranges.length; index++) {
            expect(ranges[index][0]).toBeGreaterThan(ranges[index - 1][1])
        }
    })

    it('matches nothing for a blank query', () => {
        expect(matchRanges('Author', ' ', 'fuzzy')).toEqual([])
    })
})
