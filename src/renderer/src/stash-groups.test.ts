import { describe, expect, it } from 'vitest'
import type { Stash } from '../../shared/repository-types'
import { groupStashes } from './stash-groups'

function stash(index: number, branchName: string | null): Stash {
    return {
        hash: String(index).repeat(40),
        index,
        message: `Stash ${index}`,
        branchName,
        authorName: 'A',
        authorEmail: 'a@example.com',
        gitRestages: false,
        authorDate: '2026-01-01T00:00:00Z'
    }
}

describe('groupStashes', () => {
    it('makes one group per branch, ordered by the newest stash on it', () => {
        const stashes = [stash(0, 'main'), stash(1, 'feature/search'), stash(2, 'main')]

        expect(groupStashes(stashes)).toEqual({
            ungrouped: [],
            groups: [
                { branchName: 'main', stashes: [stashes[0], stashes[2]] },
                { branchName: 'feature/search', stashes: [stashes[1]] }
            ]
        })
    })

    it('keeps stashes with no branch out of the groups', () => {
        const stashes = [stash(0, null), stash(1, 'main')]

        expect(groupStashes(stashes)).toEqual({
            ungrouped: [stashes[0]],
            groups: [{ branchName: 'main', stashes: [stashes[1]] }]
        })
    })

    it('has nothing when there are no stashes', () => {
        expect(groupStashes([])).toEqual({ ungrouped: [], groups: [] })
    })
})
