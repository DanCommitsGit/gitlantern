import { describe, expect, it } from 'vitest'
import type { DiffHunk, DiffLine } from '../../shared/repository-types'
import { extendPick, isLinePicked, pickedLineIndexes, pickLine, pickNextHunk } from './hunk-picking'

function line(kind: DiffLine['kind']): DiffLine {
    return { kind, oldLineNumber: null, newLineNumber: null, text: kind }
}

// Line 0 is context, 1-3 are changes, 4 is context and 5 is a change.
const FIRST: DiffHunk = {
    header: '@@ -1,4 +1,5 @@',
    lines: [line('context'), line('removed'), line('added'), line('added'), line('context'), line('removed')]
}
const SECOND: DiffHunk = { header: '@@ -20 +21 @@', lines: [line('removed'), line('added')] }
const HUNKS = [FIRST, SECOND]

describe('pickLine', () => {
    it('picks one changed line and ignores context lines', () => {
        expect(pickLine(HUNKS, null, 0, 2, false)).toEqual({ hunkIndex: 0, lines: { anchor: 2, focus: 2 } })
        expect(pickLine(HUNKS, null, 0, 0, false)).toBeNull()
    })

    it('extends a line pick in the same hunk and starts over in another', () => {
        const pick = pickLine(HUNKS, null, 0, 1, false)
        expect(pickLine(HUNKS, pick, 0, 5, true)).toEqual({ hunkIndex: 0, lines: { anchor: 1, focus: 5 } })
        expect(pickLine(HUNKS, pick, 1, 0, true)).toEqual({ hunkIndex: 1, lines: { anchor: 0, focus: 0 } })
    })
})

describe('pickedLineIndexes', () => {
    it('covers the changed lines between the two ends, in either order', () => {
        expect(pickedLineIndexes(HUNKS, { hunkIndex: 0, lines: { anchor: 5, focus: 2 } })).toEqual([2, 3, 5])
        expect(pickedLineIndexes(HUNKS, { hunkIndex: 0, lines: null })).toBeNull()
    })

    it('marks every changed line of a whole hunk as picked', () => {
        const pick = { hunkIndex: 0, lines: null }
        expect(isLinePicked(HUNKS, pick, 0, 3)).toBe(true)
        expect(isLinePicked(HUNKS, pick, 0, 4)).toBe(false)
        expect(isLinePicked(HUNKS, pick, 1, 0)).toBe(false)
    })
})

describe('pickNextHunk', () => {
    it('starts at the first or last hunk and stops at the ends', () => {
        expect(pickNextHunk(HUNKS, null, 1)).toEqual({ hunkIndex: 0, lines: null })
        expect(pickNextHunk(HUNKS, null, -1)).toEqual({ hunkIndex: 1, lines: null })
        expect(pickNextHunk(HUNKS, { hunkIndex: 1, lines: null }, 1)).toEqual({ hunkIndex: 1, lines: null })
        expect(pickNextHunk([], null, 1)).toBeNull()
    })

    it('turns a line pick back into a whole hunk', () => {
        expect(pickNextHunk(HUNKS, { hunkIndex: 0, lines: { anchor: 1, focus: 1 } }, 1)).toEqual({
            hunkIndex: 1,
            lines: null
        })
    })
})

describe('extendPick', () => {
    it('turns a whole hunk into its first or last changed line', () => {
        expect(extendPick(HUNKS, { hunkIndex: 0, lines: null }, 1)).toEqual({
            hunkIndex: 0,
            lines: { anchor: 1, focus: 1 }
        })
        expect(extendPick(HUNKS, { hunkIndex: 0, lines: null }, -1)).toEqual({
            hunkIndex: 0,
            lines: { anchor: 5, focus: 5 }
        })
    })

    it('moves the end over context lines and stops at the hunk edge', () => {
        const pick = { hunkIndex: 0, lines: { anchor: 3, focus: 3 } }
        expect(extendPick(HUNKS, pick, 1)).toEqual({ hunkIndex: 0, lines: { anchor: 3, focus: 5 } })
        expect(extendPick(HUNKS, { hunkIndex: 0, lines: { anchor: 3, focus: 5 } }, 1)).toEqual({
            hunkIndex: 0,
            lines: { anchor: 3, focus: 5 }
        })
        expect(extendPick(HUNKS, pick, -1)).toEqual({ hunkIndex: 0, lines: { anchor: 3, focus: 2 } })
    })

    it('starts in the first hunk when nothing is picked', () => {
        expect(extendPick(HUNKS, null, 1)).toEqual({ hunkIndex: 0, lines: { anchor: 1, focus: 1 } })
    })
})
