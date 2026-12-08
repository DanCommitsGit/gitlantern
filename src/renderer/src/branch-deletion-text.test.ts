import { describe, expect, it } from 'vitest'
import { lostCommitsText } from './branch-deletion-text'

describe('lostCommitsText', () => {
    it('counts the commits', () => {
        expect(lostCommitsText(3, 'fix', null)).toBe('3 commits are only on fix and will be lost.')
        expect(lostCommitsText(1, 'fix', null)).toBe('1 commit is only on fix and will be lost.')
    })

    it('names the remote branch when some commits are only there', () => {
        expect(lostCommitsText(2, 'fix', 'origin/fix')).toBe(
            '2 commits are only on fix and origin/fix, and will be lost.'
        )
    })
})
