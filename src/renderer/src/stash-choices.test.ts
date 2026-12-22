import { describe, expect, it } from 'vitest'
import type { RepositoryStatus } from '../../shared/repository-types'
import { stashChoicesOf, trackedPathsOf } from './stash-choices'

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

    it('ticks only tracked files at first', () => {
        expect(trackedPathsOf(stashChoicesOf(status, ['logs/']))).toEqual(['b.txt'])
    })
})
