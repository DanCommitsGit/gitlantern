import { describe, expect, it } from 'vitest'
import { rebaseActionOfKey } from './rebase-action-items'
import { movedText, problemText, pushedText } from './rebase-list-text'

const HASH = '8f20b1c0000000000000000000000000000000ab'

describe('rebase list texts', () => {
    it('says why the list cannot start', () => {
        expect(problemText({ kind: 'unchanged' })).toBe('Nothing has changed')
        expect(problemText({ kind: 'no-commits' })).toBe('Keep at least one commit')
        expect(problemText({ kind: 'no-summary', commitHash: HASH })).toBe('Write a summary for 8f20b1c')
        expect(problemText({ kind: 'nothing-to-fold-into', commitHash: HASH })).toBe(
            '8f20b1c has no older commit to go into'
        )
    })

    it('announces moves and the force push', () => {
        expect(movedText([HASH], 'up')).toBe('Moved 8f20b1c up')
        expect(movedText([HASH, HASH], 'down')).toBe('Moved 2 commits down')
        expect(pushedText(HASH, 'origin')).toBe(
            '8f20b1c is already on origin. Rebasing it will mean a force push.'
        )
    })

    it('reads the action letters in either case', () => {
        expect(['p', 'R', 'e', 's', 'f', 'd', 'x', 'Enter'].map(rebaseActionOfKey)).toEqual([
            'pick',
            'reword',
            'edit',
            'squash',
            'fixup',
            'drop',
            undefined,
            undefined
        ])
    })
})
