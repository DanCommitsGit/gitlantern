import { describe, expect, it } from 'vitest'
import { keptByText, rewriteBlockedReason } from './rewrite-text'

describe('keptByText', () => {
    it.each([
        [['fix'], 'fix keeps the old commit.'],
        [['fix', 'v1.2'], 'fix and v1.2 keep the old commit.'],
        [['fix', 'v1.2', ...Array<string>(14).fill('other')], 'fix, v1.2 and 14 more keep the old commit.']
    ])('names at most two of %j', (names, text) => {
        expect(keptByText(names, 'commit')).toBe(text)
        expect(keptByText(names, 'commits')).toBe(text.replace('commit.', 'commits.'))
    })
})

describe('rewriteBlockedReason', () => {
    it('says why a commit can not be squashed', () => {
        expect(rewriteBlockedReason('merge-commit', null, 'main')).toBe("A merge commit can't be squashed")
    })

    it('names the current branch, HEAD or the stopped operation', () => {
        expect(rewriteBlockedReason(null, null, 'main')).toBeNull()
        expect(rewriteBlockedReason('not-on-current-branch', null, 'main')).toBe('Not on main')
        expect(rewriteBlockedReason('not-on-current-branch', null, null)).toBe('Not part of HEAD')
        expect(rewriteBlockedReason(null, 'rebase', null)).toBe('Finish or abort the rebase first')
    })
})
