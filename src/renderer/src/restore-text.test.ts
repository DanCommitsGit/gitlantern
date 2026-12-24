import { describe, expect, it } from 'vitest'
import { restorePatchTextOf, restoreTextOf } from './restore-text'

describe('restoreTextOf', () => {
    it('names a single changed file', () => {
        expect(restoreTextOf([{ path: 'a.txt', status: 'M' }], 'Recycle Bin')).toEqual({
            title: 'Restore a.txt?',
            buttonLabel: 'Restore',
            description: 'Your unstaged changes to this file will be lost.',
            trackedPaths: ['a.txt']
        })
    })

    it('discards a single new file', () => {
        expect(restoreTextOf([{ path: 'new.txt', status: '?' }], 'Trash')).toEqual({
            title: 'Discard new.txt?',
            buttonLabel: 'Discard',
            description: 'This new file will be moved to the Trash.',
            trackedPaths: []
        })
    })

    it('says a renamed file that is not staged goes back to the old path', () => {
        const renamed = { path: 'new.txt', originalPath: 'old.txt', status: 'R' as const }

        expect(restoreTextOf([renamed], 'Trash')).toEqual({
            title: 'Discard new.txt?',
            buttonLabel: 'Discard',
            description: 'This new file will be moved to the Trash. old.txt will be restored.',
            trackedPaths: ['old.txt']
        })
    })

    it('counts changed and new files apart', () => {
        const changes = [
            { path: 'a.txt', status: 'M' as const },
            { path: 'b.txt', status: 'D' as const },
            { path: 'new.txt', status: '?' as const }
        ]

        expect(restoreTextOf(changes, 'Recycle Bin')).toEqual({
            title: 'Restore 3 files?',
            buttonLabel: 'Restore',
            description:
                'Your unstaged changes to 2 files will be lost. 1 new file will be moved to the Recycle Bin.',
            trackedPaths: ['a.txt', 'b.txt']
        })
    })
})

describe('restorePatchTextOf', () => {
    it('names a hunk or counts lines', () => {
        expect(restorePatchTextOf('src/a.ts', null).title).toBe('Restore this hunk in src/a.ts?')
        expect(restorePatchTextOf('src/a.ts', 1).title).toBe('Restore 1 line in src/a.ts?')
        expect(restorePatchTextOf('src/a.ts', 3)).toEqual({
            title: 'Restore 3 lines in src/a.ts?',
            description: 'These unstaged changes will be lost.'
        })
    })
})
