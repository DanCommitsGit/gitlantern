import { describe, expect, it } from 'vitest'
import type { DiffLine } from '../../shared/repository-types'
import { alignDiff } from './diff-alignment'
import { segmentSpans, spansBetween, tokensByLineNumber, wordLineSpans } from './diff-highlight'
import { wordLines } from './diff-rows'
import type { CodeToken } from './shiki-tokens'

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
            (line) => (line === added ? constTokens : undefined)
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
        const tokensOf = (diffLine: DiffLine): CodeToken[] | undefined =>
            diffLine === removed ? letTokens : diffLine === added ? constTokens : undefined

        const spans = wordLineSpans(wordLine, tokensOf)

        expect(spans.map((segment) => segment.kind)).toEqual(['removed', 'added', 'common'])
        expect(spans[0].spans).toEqual([{ text: 'let', style: KEYWORD }])
        expect(spans[1].spans).toEqual([{ text: 'const', style: KEYWORD }])
        expect(spans[2].spans).toEqual([
            { text: ' ', style: {} },
            { text: 'x', style: NAME }
        ])
    })
})

describe('tokensByLineNumber', () => {
    const OLD_TOKENS: CodeToken[] = [{ offset: 0, text: 'a', style: KEYWORD }]
    const NEW_TOKENS: CodeToken[] = [{ offset: 0, text: 'b', style: NAME }]
    const oldFile = { lines: ['a', 'same'], tokens: [OLD_TOKENS, OLD_TOKENS] }
    const newFile = { lines: ['b', 'same'], tokens: [NEW_TOKENS, NEW_TOKENS] }
    const tokensOf = tokensByLineNumber(oldFile, newFile)
    const at = (
        kind: DiffLine['kind'],
        oldLineNumber: number | null,
        newLineNumber: number | null,
        text: string
    ): CodeToken[] | undefined => tokensOf({ kind, oldLineNumber, newLineNumber, text })

    it('reads removed lines from the old file and other lines from the new file', () => {
        expect(at('removed', 1, null, 'a')).toBe(OLD_TOKENS)
        expect(at('added', null, 1, 'b')).toBe(NEW_TOKENS)
        expect(at('context', 2, 2, 'same')).toBe(NEW_TOKENS)
    })

    it("reads an unchanged line from the old file when only the old file's text matches", () => {
        expect(at('context', 1, 1, 'a')).toBe(OLD_TOKENS)
    })

    it('leaves out a line whose text differs from the file', () => {
        expect(at('added', null, 1, 'changed since')).toBeUndefined()
        expect(at('added', null, 3, '')).toBeUndefined()
        expect(
            tokensByLineNumber(
                null,
                null
            )({ kind: 'removed', oldLineNumber: 1, newLineNumber: null, text: 'a' })
        ).toBeUndefined()
    })
})
