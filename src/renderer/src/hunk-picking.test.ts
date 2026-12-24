import { describe, expect, it } from 'vitest'
import type { DiffHunk, DiffLine } from '../../shared/repository-types'
import {
    extendPick,
    isLinePicked,
    pickLine,
    pickNextHunk,
    type HunkPick,
    type OldPartnerOf,
    type PickGesture
} from './hunk-picking'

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

// In the first hunk, line 2 replaces line 1. No other line replaces one.
const oldPartnerOf: OldPartnerOf = (hunkIndex, lineIndex) =>
    hunkIndex === 0 && lineIndex === 2 ? 1 : undefined

const pickOf = (picked: number[], anchor: number, focus = anchor, hunkIndex = 0): HunkPick => ({
    hunkIndex,
    lines: { picked, anchor, focus }
})

const clicked = (
    pick: HunkPick | null,
    lineIndex: number,
    gesture: PickGesture,
    hunkIndex = 0
): HunkPick | null => pickLine(HUNKS, pick, hunkIndex, lineIndex, gesture, oldPartnerOf)

describe('pickLine', () => {
    it('picks one changed line and ignores context lines', () => {
        expect(clicked(null, 3, 'replace')).toEqual(pickOf([3], 3))
        expect(clicked(null, 0, 'replace')).toBeNull()
    })

    it('takes the old line along with the new line that replaces it, one way only', () => {
        expect(clicked(null, 2, 'replace')).toEqual(pickOf([1, 2], 2))
        expect(clicked(null, 1, 'replace')).toEqual(pickOf([1], 1))
    })

    it('extends a line pick in the same hunk and starts over in another', () => {
        const pick = clicked(null, 3, 'replace')
        expect(clicked(pick, 5, 'extend')).toEqual(pickOf([3, 5], 3, 5))
        expect(clicked(pick, 2, 'extend')).toEqual(pickOf([1, 2, 3], 3, 2))
        expect(clicked(pick, 0, 'extend', 1)).toEqual(pickOf([0], 0, 0, 1))
    })

    it('toggles a new line together with its old line', () => {
        const added = clicked(clicked(null, 5, 'replace'), 2, 'toggle')
        expect(added).toEqual(pickOf([1, 2, 5], 2))
        expect(clicked(added, 2, 'toggle')).toEqual(pickOf([5], 2))
        expect(clicked(null, 2, 'toggle')).toEqual(pickOf([1, 2], 2))
        expect(clicked(added, 0, 'toggle', 1)).toEqual(pickOf([0], 0, 0, 1))
    })

    it('toggles an old line alone, and returns null once nothing is picked', () => {
        const newLineAlone = clicked(clicked(null, 2, 'replace'), 1, 'toggle')
        expect(newLineAlone).toEqual(pickOf([2], 1))
        expect(clicked(newLineAlone, 1, 'toggle')).toEqual(pickOf([1, 2], 1))
        expect(clicked(clicked(null, 3, 'replace'), 1, 'toggle')).toEqual(pickOf([1, 3], 1))
        expect(clicked(clicked(null, 3, 'replace'), 3, 'toggle')).toBeNull()
    })

    it('removes one line from a whole hunk with toggle', () => {
        expect(clicked({ hunkIndex: 0, lines: null }, 3, 'toggle')).toEqual(pickOf([1, 2, 5], 3))
    })

    it('extends from the toggled line', () => {
        const toggled = clicked(clicked(null, 1, 'replace'), 5, 'toggle')
        expect(clicked(toggled, 3, 'extend')).toEqual(pickOf([3, 5], 5, 3))
    })
})

describe('isLinePicked', () => {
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
        expect(pickNextHunk(HUNKS, pickOf([1], 1), 1)).toEqual({ hunkIndex: 1, lines: null })
    })
})

describe('extendPick', () => {
    const extended = (pick: HunkPick | null, step: 1 | -1): HunkPick | null =>
        extendPick(HUNKS, pick, step, oldPartnerOf)

    it('turns a whole hunk into its first or last changed line', () => {
        expect(extended({ hunkIndex: 0, lines: null }, 1)).toEqual(pickOf([1], 1))
        expect(extended({ hunkIndex: 0, lines: null }, -1)).toEqual(pickOf([5], 5))
    })

    it('moves the end over context lines and stops at the hunk edge', () => {
        const pick = pickOf([3], 3)
        expect(extended(pick, 1)).toEqual(pickOf([3, 5], 3, 5))
        expect(extended(pickOf([3, 5], 3, 5), 1)).toEqual(pickOf([3, 5], 3, 5))
        expect(extended(pick, -1)).toEqual(pickOf([1, 2, 3], 3, 2))
    })

    it('starts in the first hunk when nothing is picked', () => {
        expect(extended(null, 1)).toEqual(pickOf([1], 1))
    })
})
