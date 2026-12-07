import { describe, expect, it } from 'vitest'
import { parseStatusSummary } from './status-summary'

describe('parseStatusSummary', () => {
    it('reads the branch, changes and commits ahead', () => {
        const output = [
            '# branch.oid 1234',
            '# branch.head main',
            '# branch.upstream origin/main',
            '# branch.ab +3 -1',
            '1 .M N... 100644 100644 100644 aaa bbb a.txt',
            ''
        ].join('\0')

        expect(parseStatusSummary(output)).toEqual({ branchName: 'main', hasChanges: true, aheadCount: 3 })
    })

    it('counts an untracked file as a change', () => {
        expect(parseStatusSummary('# branch.head main\0? new.txt\0').hasChanges).toBe(true)
    })

    it('reads a clean detached HEAD with no upstream', () => {
        expect(parseStatusSummary('# branch.oid 1234\0# branch.head (detached)\0')).toEqual({
            branchName: null,
            hasChanges: false,
            aheadCount: 0
        })
    })
})
