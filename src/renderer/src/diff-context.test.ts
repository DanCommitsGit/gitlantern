import { describe, expect, it } from 'vitest'
import type { DiffHunk, DiffLine } from '../../shared/repository-types'
import { diffPieces, hunkSides, toFileText, type DiffPiece, type FileText } from './diff-context'

const hunk = (header: string): DiffHunk => ({ header, lines: [] })

const fileOf = (lineCount: number, endsWithLineBreak = true): FileText => ({
    lines: Array.from({ length: lineCount }, (_unused, index) => `line ${index + 1}`),
    endsWithLineBreak
})

const context = (oldLineNumber: number, newLineNumber: number, text: string): DiffLine => ({
    kind: 'context',
    oldLineNumber,
    newLineNumber,
    text
})

// Each piece as a short string, for comparing whole layouts.
function layout(pieces: DiffPiece[]): string[] {
    return pieces.map((piece) => {
        switch (piece.kind) {
            case 'hunk':
                return `hunk ${piece.hunkIndex}`
            case 'context':
                return `lines ${piece.lines[0].newLineNumber}-${piece.lines.at(-1)?.newLineNumber}`
            case 'gap':
                return `gap ${piece.gap.range.first}-${piece.gap.range.last}`
        }
    })
}

describe('toFileText', () => {
    it.each([
        ['a file ending in a line break', 'a\nb\n', { lines: ['a', 'b'], endsWithLineBreak: true }],
        ['a file without a final line break', 'a\nb', { lines: ['a', 'b'], endsWithLineBreak: false }],
        ['Windows line breaks', 'a\r\nb\r\n', { lines: ['a', 'b'], endsWithLineBreak: true }],
        ['an empty file', '', { lines: [], endsWithLineBreak: false }]
    ])('reads %s', (_description, text, expected) => {
        expect(toFileText(text)).toEqual(expected)
    })
})

describe('hunkSides', () => {
    it('reads where each side starts and ends', () => {
        expect(hunkSides('@@ -3,4 +3,5 @@ function main()')).toEqual({
            old: { first: 3, next: 7 },
            new: { first: 3, next: 8 }
        })
    })

    it('reads a count of one that git leaves out', () => {
        expect(hunkSides('@@ -3 +3 @@')).toEqual({ old: { first: 3, next: 4 }, new: { first: 3, next: 4 } })
    })

    it('reads a side with no lines as the place after the line it names', () => {
        expect(hunkSides('@@ -5,2 +4,0 @@')).toEqual({
            old: { first: 5, next: 7 },
            new: { first: 5, next: 5 }
        })
        expect(hunkSides('@@ -10,0 +11,2 @@')).toEqual({
            old: { first: 11, next: 11 },
            new: { first: 11, next: 13 }
        })
    })
})

describe('diffPieces', () => {
    it('shows only the hunks when the length of the file is unknown', () => {
        expect(layout(diffPieces([hunk('@@ -50,3 +50,3 @@')], null, null, []))).toEqual(['hunk 0'])
    })

    it('puts gaps above, between and below the hunks', () => {
        const hunks = [hunk('@@ -10,3 +10,4 @@'), hunk('@@ -50,3 +51,3 @@')]

        expect(layout(diffPieces(hunks, 100, null, []))).toEqual([
            'gap 1-9',
            'hunk 0',
            'gap 14-50',
            'hunk 1',
            'gap 54-100'
        ])
    })

    it('has no gap above a hunk at the first line or below one at the last line', () => {
        expect(layout(diffPieces([hunk('@@ -1,3 +1,3 @@')], 3, null, []))).toEqual(['hunk 0'])
    })

    it('has no gaps for a deleted file', () => {
        expect(layout(diffPieces([hunk('@@ -1,2 +0,0 @@')], 0, null, []))).toEqual(['hunk 0'])
    })

    it('numbers shown lines on both sides across a hunk that adds lines', () => {
        const hunks = [hunk('@@ -10,0 +11,2 @@'), hunk('@@ -40,3 +42,3 @@')]

        const pieces = diffPieces(hunks, 60, fileOf(60), [{ first: 13, last: 14 }])

        expect(pieces[2]).toEqual({
            kind: 'context',
            lines: [context(11, 13, 'line 13'), context(12, 14, 'line 14')]
        })
    })

    it('numbers shown lines above the first hunk the same on both sides', () => {
        const pieces = diffPieces([hunk('@@ -5,2 +4,0 @@')], 10, fileOf(10), [{ first: 1, last: 2 }])

        expect(pieces[0]).toEqual({
            kind: 'context',
            lines: [context(1, 1, 'line 1'), context(2, 2, 'line 2')]
        })
    })

    it('keeps lines hidden until the file is read', () => {
        expect(layout(diffPieces([hunk('@@ -50,3 +50,3 @@')], 100, null, [{ first: 1, last: 100 }]))).toEqual(
            ['gap 1-49', 'hunk 0', 'gap 53-100']
        )
    })

    it('splits a gap around the lines shown from each end', () => {
        const pieces = diffPieces([hunk('@@ -1,3 +1,3 @@'), hunk('@@ -90,3 +90,3 @@')], 92, fileOf(92), [
            { first: 4, last: 23 },
            { first: 70, last: 89 }
        ])

        expect(layout(pieces)).toEqual(['hunk 0', 'lines 4-23', 'gap 24-69', 'lines 70-89', 'hunk 1'])
    })

    describe('expander steps', () => {
        it('offers both steps between hunks', () => {
            const pieces = diffPieces([hunk('@@ -1,3 +1,3 @@'), hunk('@@ -90,3 +90,3 @@')], 92, null, [])

            expect(pieces[1]).toEqual({
                kind: 'gap',
                gap: {
                    range: { first: 4, last: 89 },
                    downStep: { first: 4, last: 23 },
                    upStep: { first: 70, last: 89 }
                }
            })
        })

        it('offers only the up step at the top of the file and the down step at the end', () => {
            const pieces = diffPieces([hunk('@@ -50,3 +50,3 @@')], 100, null, [])

            expect(pieces[0]).toMatchObject({ gap: { downStep: null, upStep: { first: 30, last: 49 } } })
            expect(pieces[2]).toMatchObject({ gap: { downStep: { first: 53, last: 72 }, upStep: null } })
        })

        it('offers no steps for a gap of 20 lines or fewer', () => {
            const pieces = diffPieces([hunk('@@ -21,3 +21,3 @@')], 23, null, [])

            expect(pieces[0]).toEqual({
                kind: 'gap',
                gap: { range: { first: 1, last: 20 }, downStep: null, upStep: null }
            })
        })
    })

    describe('the whole file', () => {
        const hunks = [hunk('@@ -3,1 +3,1 @@')]

        it('shows every line, then the empty line after the last line break', () => {
            const pieces = diffPieces(hunks, 5, fileOf(5), [{ first: 1, last: 5 }])

            expect(layout(pieces)).toEqual(['lines 1-2', 'hunk 0', 'lines 4-6'])
            expect(pieces[2]).toMatchObject({ lines: [{}, {}, context(6, 6, '')] })
        })

        it('has no empty line at the end of a file without a final line break', () => {
            const pieces = diffPieces(hunks, 5, fileOf(5, false), [{ first: 1, last: 5 }])

            expect(layout(pieces)).toEqual(['lines 1-2', 'hunk 0', 'lines 4-5'])
        })

        it('leaves the empty line to the last hunk when it reaches the end', () => {
            const pieces = diffPieces([hunk('@@ -4,2 +4,2 @@')], 5, fileOf(5), [{ first: 1, last: 5 }])

            expect(layout(pieces)).toEqual(['lines 1-3', 'hunk 0'])
        })
    })
})
