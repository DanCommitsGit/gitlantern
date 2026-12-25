import { describe, expect, it } from 'vitest'
import { ansiRuns } from './ansi-text'

describe('ansiRuns', () => {
    it.each([
        [31, 'text-danger'],
        [32, 'text-ok'],
        [33, 'text-lamp'],
        [34, 'text-info'],
        [35, 'text-theirs'],
        [36, 'text-lane-1']
    ])('colors code %i and its bright variant', (code, className) => {
        expect(ansiRuns(`\x1b[${code}ma`)).toEqual([{ text: 'a', className }])
        expect(ansiRuns(`\x1b[${code + 60}ma`)).toEqual([{ text: 'a', className }])
    })

    it('keeps bold with a color until a reset', () => {
        expect(ansiRuns('\x1b[1;32mnew\x1b[m plain')).toEqual([
            { text: 'new', className: 'text-ok font-semibold' },
            { text: ' plain', className: '' }
        ])
    })

    it('merges neighbouring text with the same style', () => {
        expect(ansiRuns('a\x1b[0mb\x1b[37mc\x1b[41md\x1b[Ke')).toEqual([{ text: 'abcde', className: '' }])
    })

    it('leaves out 256 colors, RGB colors and backgrounds without reading their numbers as codes', () => {
        expect(ansiRuns('\x1b[38;5;1ma\x1b[48;2;1;31;32mb')).toEqual([{ text: 'ab', className: '' }])
    })
})
