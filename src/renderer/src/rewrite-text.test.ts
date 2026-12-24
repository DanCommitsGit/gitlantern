import { describe, expect, it } from 'vitest'
import { keptByText, moveBranchesText, rewriteBlockedReason, unlistedBranchesText } from './rewrite-text'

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

describe('moveBranchesText', () => {
    it('names at most two branches, and keeps the whole list for hovering', () => {
        expect(moveBranchesText(['fix'])).toBe('Also move fix to the new commit')
        expect(moveBranchesText(['tag-index', 'search', 'one', 'two'])).toBe(
            'Also move tag-index, search and 2 more to the new commits'
        )
        expect(unlistedBranchesText(['fix', 'search'])).toBeNull()
        expect(unlistedBranchesText(['fix', 'search', 'one'])).toBe('fix, search, one')
    })
})

describe('rewriteBlockedReason', () => {
    it('says why a commit can not be squashed', () => {
        expect(rewriteBlockedReason('squash', 'merge-commit', null, 'main')).toBe(
            "A merge commit can't be squashed"
        )
        expect(rewriteBlockedReason('drop', 'merge-commit', null, 'main')).toBe(
            "A merge commit can't be dropped"
        )
        expect(rewriteBlockedReason('drop', 'only-commit', null, 'main')).toBe(
            "The only commit can't be dropped"
        )
    })

    it('names the current branch, HEAD or the stopped operation', () => {
        expect(rewriteBlockedReason('squash', null, null, 'main')).toBeNull()
        expect(rewriteBlockedReason('squash', 'not-on-current-branch', null, 'main')).toBe('Not on main')
        expect(rewriteBlockedReason('squash', 'not-on-current-branch', null, null)).toBe('Not part of HEAD')
        expect(rewriteBlockedReason('squash', null, 'rebase', null)).toBe('Finish or abort the rebase first')
    })
})
