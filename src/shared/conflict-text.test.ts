import { describe, expect, it } from 'vitest'
import { hasConflictMarkers, joinConflictText, parseConflictText, pickConflictSide } from './conflict-text'

const MERGED = ['a', '<<<<<<< HEAD', 'ours', '=======', 'theirs', '>>>>>>> feature', 'c', ''].join('\n')

describe('parseConflictText', () => {
    it('splits a file into text and conflict blocks', () => {
        expect(parseConflictText(MERGED, 7).segments).toEqual([
            { kind: 'text', lines: ['a'] },
            {
                kind: 'conflict',
                ours: ['ours'],
                theirs: ['theirs'],
                rawLines: ['<<<<<<< HEAD', 'ours', '=======', 'theirs', '>>>>>>> feature']
            },
            { kind: 'text', lines: ['c'] }
        ])
    })

    it('leaves out the base section of a diff3 block', () => {
        const text = ['<<<<<<< HEAD', 'ours', '||||||| base', 'base', '=======', 'theirs', '>>>>>>> x'].join(
            '\n'
        )
        expect(parseConflictText(text, 7).segments).toMatchObject([
            { kind: 'conflict', ours: ['ours'], theirs: ['theirs'] }
        ])
    })

    it('uses the marker size it is given', () => {
        const text = ['<<<<<<< not', '<<<<<<<<<< HEAD', 'ours', '==========', 'theirs', '>>>>>>>>>> x'].join(
            '\n'
        )
        expect(parseConflictText(text, 10).segments).toMatchObject([
            { kind: 'text', lines: ['<<<<<<< not'] },
            { kind: 'conflict', ours: ['ours'], theirs: ['theirs'] }
        ])
    })

    it('keeps a block that never ends as text', () => {
        const text = ['<<<<<<< HEAD', 'ours', '======='].join('\n')
        expect(parseConflictText(text, 7).segments).toEqual([
            { kind: 'text', lines: ['<<<<<<< HEAD', 'ours', '======='] }
        ])
    })

    it('writes the file back unchanged, line breaks included', () => {
        const crlf = MERGED.replaceAll('\n', '\r\n')
        expect(joinConflictText(parseConflictText(crlf, 7))).toBe(crlf)
        expect(joinConflictText(parseConflictText(MERGED.trimEnd(), 7))).toBe(MERGED.trimEnd())
    })
})

describe('hasConflictMarkers', () => {
    it.each([
        ['<<<<<<< HEAD', true],
        ['<<<<<<<', true],
        ['|||||||', true],
        ['>>>>>>> feature\r', true],
        ['=======', true],
        ['======= text', false],
        ['========', false],
        ['<<<<<<<< HEAD', false],
        ['<<<<<<<x', false]
    ])('%j is a marker: %s', (line, expected) => {
        expect(hasConflictMarkers(`a\n${line}\nb`, 7)).toBe(expected)
    })
})

describe('pickConflictSide', () => {
    const parsed = parseConflictText(MERGED, 7)

    it.each([
        ['ours', ['a', 'ours', 'c']],
        ['theirs', ['a', 'theirs', 'c']],
        ['both', ['a', 'ours', 'theirs', 'c']]
    ] as const)('keeps %s and joins the text around it', (choice, lines) => {
        expect(pickConflictSide(parsed, 1, choice).segments).toEqual([{ kind: 'text', lines }])
    })

    it('writes the picked lines with the file line breaks', () => {
        const crlf = parseConflictText(MERGED.replaceAll('\n', '\r\n'), 7)
        expect(joinConflictText(pickConflictSide(crlf, 1, 'ours'))).toBe('a\r\nours\r\nc\r\n')
    })
})
