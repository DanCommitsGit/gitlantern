import { describe, expect, it } from 'vitest'
import type { RepositoryStatus } from '../../shared/repository-types'
import { conflictSidesOf, sideLabelOf, sideNameOf } from './conflict-sides'

describe('conflict sides in a rebase onto the branch', () => {
    const status = {
        branchName: null,
        operation: {
            kind: 'rebase',
            oursName: '1234567',
            theirsName: 'main',
            stoppedAt: { shortHash: '034eac8', summary: 'Filter results' },
            message: { summary: 'Filter results', description: '' },
            changedSinceStopCount: 0,
            canSkip: false,
            hasEarlierWork: false,
            inPlace: { branchName: 'main' }
        }
    } as RepositoryStatus

    it('names them by the commit git stopped at', () => {
        const sides = conflictSidesOf(status)

        expect(sideLabelOf(sides, 'ours')).toBe('Commits before 034eac8 (ours)')
        expect(sideLabelOf(sides, 'theirs')).toBe('034eac8 (theirs)')
        expect(sideNameOf(sides, 'ours')).toBe('commits before 034eac8')
        expect(sideLabelOf(sides, 'ours', false)).toBe('commits before 034eac8 (ours)')
    })
})
