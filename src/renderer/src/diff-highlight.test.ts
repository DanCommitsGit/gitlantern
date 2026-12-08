import { describe, expect, it } from 'vitest'
import type { DiffLine } from '../../shared/repository-types'
import { languageOf, type CodeToken } from './code-highlighter'
import { alignDiff } from './diff-alignment'
import { codeSides, segmentSpans, spansBetween, wordLineSpans } from './diff-highlight'
import { wordLines } from './diff-rows'

const line = (kind: DiffLine['kind'], text: string): DiffLine => ({
    kind,
    oldLineNumber: kind === 'added' ? null : 1,
    newLineNumber: kind === 'removed' ? null : 1,
    text
})

const KEYWORD = { '--shiki-light': 'red' }
const NAME = { '--shiki-light': 'blue' }

// `const x` as a keyword, a space and a name.
const constTokens: CodeToken[] = [
    { offset: 0, text: 'const', style: KEYWORD },
    { offset: 5, text: ' ', style: {} },
    { offset: 6, text: 'x', style: NAME }
]

describe('spansBetween', () => {
    it('splits tokens at the range ends', () => {
        expect(spansBetween('const x', constTokens, 3, 7)).toEqual([
            { text: 'st', style: KEYWORD },
            { text: ' ', style: {} },
            { text: 'x', style: NAME }
        ])
    })

    it('keeps text no token covers', () => {
        expect(spansBetween('const x = 1', constTokens)).toEqual([
            { text: 'const', style: KEYWORD },
            { text: ' ', style: {} },
            { text: 'x', style: NAME },
            { text: ' = 1' }
        ])
    })

    it('shows a line without tokens as plain text', () => {
        expect(spansBetween('const x', undefined)).toEqual([{ text: 'const x' }])
    })
})

describe('segmentSpans', () => {
    it('colors each word segment from its place in the line', () => {
        const added = line('added', 'const x')
        const spans = segmentSpans(
            added,
            [
                { kind: 'common', text: 'const ' },
                { kind: 'added', text: 'x' }
            ],
            new Map([[added, constTokens]])
        )

        expect(spans).toEqual([
            {
                kind: 'common',
                spans: [
                    { text: 'const', style: KEYWORD },
                    { text: ' ', style: {} }
                ]
            },
            { kind: 'added', spans: [{ text: 'x', style: NAME }] }
        ])
    })
})

describe('wordLineSpans', () => {
    it('colors removed words from the old line and other words from the new line', () => {
        const removed = line('removed', 'let x')
        const added = line('added', 'const x')
        const [wordLine] = wordLines(alignDiff([{ header: '', lines: [removed, added] }])[0])
        const letTokens: CodeToken[] = [
            { offset: 0, text: 'let', style: KEYWORD },
            { offset: 3, text: ' x', style: NAME }
        ]
        const lineTokens = new Map([
            [removed, letTokens],
            [added, constTokens]
        ])

        const spans = wordLineSpans(wordLine, lineTokens)

        expect(spans.map((segment) => segment.kind)).toEqual(['removed', 'added', 'common'])
        expect(spans[0].spans).toEqual([{ text: 'let', style: KEYWORD }])
        expect(spans[1].spans).toEqual([{ text: 'const', style: KEYWORD }])
        expect(spans[2].spans).toEqual([
            { text: ' ', style: {} },
            { text: 'x', style: NAME }
        ])
    })
})

describe('codeSides', () => {
    it('reads unchanged lines on both sides and leaves out notes', () => {
        const unchanged = line('context', 'a')
        const removed = line('removed', 'b')
        const added = line('added', 'c')
        const note = line('no-newline', '\\ No newline at end of file')
        const shown = line('context', 'd')

        const sides = codeSides(
            [
                { kind: 'hunk', hunkIndex: 0 },
                { kind: 'context', lines: [shown] }
            ],
            [{ header: '', lines: [unchanged, removed, note, added] }]
        )

        expect(sides).toEqual({ old: [unchanged, removed, shown], new: [unchanged, added, shown] })
    })
})

describe('languageOf', () => {
    it('finds the language from the extension or the file name', () => {
        expect(languageOf('src/app.tsx')).toBe('tsx')
        expect(languageOf('Dockerfile')).toBe('dockerfile')
        expect(languageOf('notes.txt')).toBeNull()
        expect(languageOf('README')).toBeNull()
    })
})
