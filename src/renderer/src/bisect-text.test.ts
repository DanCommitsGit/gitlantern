import { describe, expect, it } from 'vitest'
import type { Bisect } from '../../shared/repository-types'
import { bisectBannerText, bisectButtons, endWarning } from './bisect-text'

const terms = { goodTerm: 'good', badTerm: 'bad', hasCommitsOnNoBranch: false }
const commit = { shortHash: '1a2b3c4', summary: 'Add tag index store' }
const unmarked = { commit, markedAs: null }

describe('bisectBannerText', () => {
    it.each<[Bisect, string, string[]]>([
        [
            { ...terms, step: 'mark', missing: 'both', ...unmarked },
            'Bisecting: mark a good and a bad commit',
            ['1a2b3c4 Add tag index store is checked out']
        ],
        [
            { ...terms, goodTerm: 'old', badTerm: 'new', step: 'mark', missing: 'good', ...unmarked },
            'Bisecting: mark an old commit',
            ['1a2b3c4 Add tag index store is checked out']
        ],
        [
            { ...terms, step: 'test', ...unmarked, stepsLeft: 2 },
            'Testing 1a2b3c4 Add tag index store',
            ['about 2 steps left']
        ],
        [
            { ...terms, step: 'found', commitHash: 'a', commit },
            '1a2b3c4 Add tag index store is the first bad commit',
            []
        ],
        [
            { ...terms, step: 'undecided', commitCount: 3 },
            "git can't tell which commit is the first bad one",
            ['3 possible commits']
        ]
    ])('says where %o stands', (bisect, title, details) => {
        expect(bisectBannerText(bisect)).toEqual({ title, details })
    })
})

describe('bisectButtons', () => {
    it('uses the terms of the bisect on the buttons and in the commands', () => {
        const buttons = bisectButtons({
            ...terms,
            goodTerm: 'old',
            badTerm: 'new',
            step: 'test',
            ...unmarked,
            stepsLeft: 1
        })
        expect(buttons.map((button) => [button.label, button.preview.typedCommand])).toEqual([
            ['Old', 'git bisect old'],
            ['New', 'git bisect new'],
            ['Skip commit', 'git bisect skip'],
            ['End bisect', 'git bisect reset']
        ])
    })

    it('turns off the opposite mark on a commit that is already marked', () => {
        const buttons = bisectButtons({ ...terms, step: 'mark', missing: 'good', commit, markedAs: 'bad' })
        expect(buttons.map((button) => button.blockedReason)).toEqual([
            'This commit is marked bad. Switch to another commit first.',
            null,
            null,
            null
        ])
    })

    it('leaves only End bisect once nothing is left to mark', () => {
        const buttons = bisectButtons({ ...terms, step: 'found', commitHash: 'a', commit })
        expect(buttons.map((button) => button.label)).toEqual(['End bisect'])
    })
})

it('warns before ending only when something would be lost', () => {
    expect(endWarning({ ...terms, step: 'mark', missing: 'both', ...unmarked })).toBeNull()
    expect(endWarning({ ...terms, step: 'mark', missing: 'bad', ...unmarked })).toMatch('marks')
    expect(endWarning({ ...terms, step: 'test', ...unmarked, stepsLeft: 1 })).toMatch('marks')
    expect(endWarning({ ...terms, step: 'found', commitHash: 'a', commit })).toBeNull()
    const withCommits = { ...terms, hasCommitsOnNoBranch: true }
    expect(endWarning({ ...withCommits, step: 'found', commitHash: 'a', commit })).toMatch('no branch')
})
