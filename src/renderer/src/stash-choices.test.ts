import { describe, expect, it } from 'vitest'
import type { RepositoryStatus } from '../../shared/repository-types'
import { initialTicksOf, stashChoicesOf } from './stash-choices'

const status = {
    staged: [{ path: 'b.txt', status: 'M' }],
    unstaged: [
        { path: 'a.txt', status: '?' },
        { path: 'b.txt', status: 'M' },
        { path: 'c.txt', status: 'U' }
    ]
} as RepositoryStatus

describe('stashChoicesOf', () => {
    it('lists each file once, then the ignored ones, without conflicted files', () => {
        const choices = stashChoicesOf(status, ['logs/'])
        expect(choices.map(({ path, isPartlyStaged }) => [path, isPartlyStaged])).toEqual([
            ['a.txt', false],
            ['b.txt', true],
            ['logs/', false]
        ])
    })

    it('ticks tracked files at first, and untracked ones when asked to', () => {
        const choices = stashChoicesOf(status, ['logs/'])
        expect(initialTicksOf(choices, false)).toEqual(['b.txt'])
        expect(initialTicksOf(choices, true)).toEqual(['a.txt', 'b.txt'])
    })
})
