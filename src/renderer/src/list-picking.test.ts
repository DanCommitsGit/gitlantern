import { describe, expect, it } from 'vitest'
import { pickListItem, type ListPick } from './list-picking'

const FILES = ['a', 'b', 'c', 'd']

function picked(paths: string[], anchor: string | null = paths[0] ?? null): ListPick {
    return { items: new Set(paths), anchor }
}

function pathsOf(result: ListPick): string[] {
    return [...result.items].sort()
}

const PLAIN = { toggle: false, range: false }
const TOGGLE = { toggle: true, range: false }
const RANGE = { toggle: false, range: true }

describe('pickListItem', () => {
    it('picks only the clicked file without a modifier', () => {
        const result = pickListItem(FILES, picked(['a', 'b']), 'c', PLAIN)
        expect(pathsOf(result)).toEqual(['c'])
        expect(result.shownItem).toBe('c')
    })

    it('adds a file with Ctrl', () => {
        const result = pickListItem(FILES, picked(['a']), 'c', TOGGLE)
        expect(pathsOf(result)).toEqual(['a', 'c'])
        expect(result.shownItem).toBe('c')
    })

    it('takes a picked file out with Ctrl and shows one that is still picked', () => {
        const result = pickListItem(FILES, picked(['a', 'b', 'c']), 'c', TOGGLE)
        expect(pathsOf(result)).toEqual(['a', 'b'])
        expect(result.shownItem).toBe('b')
    })

    it('keeps the only picked file picked', () => {
        expect(pathsOf(pickListItem(FILES, picked(['a']), 'a', TOGGLE))).toEqual(['a'])
    })

    it('picks a range with Shift, in either direction, from the same anchor', () => {
        const down = pickListItem(FILES, picked(['b']), 'd', RANGE)
        expect(pathsOf(down)).toEqual(['b', 'c', 'd'])
        const up = pickListItem(FILES, down, 'a', RANGE)
        expect(pathsOf(up)).toEqual(['a', 'b'])
        expect(up.anchor).toBe('b')
    })

    it('picks one file when the anchor has left the list', () => {
        expect(pathsOf(pickListItem(FILES, picked(['gone']), 'c', RANGE))).toEqual(['c'])
    })
})
