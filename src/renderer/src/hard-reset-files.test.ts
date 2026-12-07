import { describe, expect, it } from 'vitest'
import { filesLostByHardReset } from './hard-reset-files'

describe('filesLostByHardReset', () => {
    it('lists staged and unstaged files once each, and leaves out untracked files', () => {
        expect(
            filesLostByHardReset({
                staged: [
                    { path: 'a.txt', status: 'M' },
                    { path: 'new.txt', status: 'A' }
                ],
                unstaged: [
                    { path: 'a.txt', status: 'M' },
                    { path: 'b.txt', status: 'D' },
                    { path: 'scratch.txt', status: '?' }
                ]
            })
        ).toEqual(['a.txt', 'new.txt', 'b.txt'])
    })

    it('lists nothing when no tracked file has changes', () => {
        expect(
            filesLostByHardReset({ staged: [], unstaged: [{ path: 'scratch.txt', status: '?' }] })
        ).toEqual([])
    })
})
