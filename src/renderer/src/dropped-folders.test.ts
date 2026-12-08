import { describe, expect, it } from 'vitest'
import { foldersToOpen } from './dropped-folders'

describe('foldersToOpen', () => {
    it('opens every dropped folder up to the limit', () => {
        expect(foldersToOpen(['a', 'b', 'c', 'd', 'e'])).toEqual({
            folders: ['a', 'b', 'c', 'd', 'e'],
            isTruncated: false
        })
    })

    it('opens the first five when more are dropped', () => {
        expect(foldersToOpen(['a', 'b', 'c', 'd', 'e', 'f'])).toEqual({
            folders: ['a', 'b', 'c', 'd', 'e'],
            isTruncated: true
        })
    })

    it('skips items that are not on disk', () => {
        expect(foldersToOpen(['', 'a', ''])).toEqual({ folders: ['a'], isTruncated: false })
    })
})
