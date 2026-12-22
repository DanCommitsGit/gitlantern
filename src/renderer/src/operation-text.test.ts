import { describe, expect, it } from 'vitest'
import type { Operation } from '../../shared/repository-types'
import {
    abortLossText,
    operationBannerText,
    skipHoverText,
    skipLossText,
    stashLossText
} from './operation-text'

const rebase: Operation = {
    kind: 'rebase',
    oursName: 'main',
    theirsName: 'feature/login',
    stoppedAt: { shortHash: 'a1b2c3d', summary: 'Add login form' },
    message: { summary: 'Add login form', description: '' },
    changedSinceStopCount: 0,
    canSkip: false
}

describe('operationBannerText', () => {
    it('names the operation, where it stopped and the files left', () => {
        expect(operationBannerText(rebase, 1)).toEqual({
            title: 'Rebasing feature/login onto main',
            details: ['stopped at a1b2c3d Add login form', '1 file left']
        })
    })

    it("calls a rebase onto the branch's own history an interactive rebase", () => {
        expect(operationBannerText({ ...rebase, inPlace: { branchName: 'main' } }, 1)?.title).toBe(
            'Interactive rebase of main'
        )
        expect(operationBannerText({ ...rebase, inPlace: { branchName: null } }, 1)?.title).toBe(
            'Interactive rebase'
        )
    })

    it('leaves out where a merge stopped, which has no commit of its own', () => {
        const merge: Operation = { ...rebase, kind: 'merge', stoppedAt: null }
        expect(operationBannerText(merge, 0)).toEqual({
            title: 'Merging feature/login into main',
            details: ['No conflicts left']
        })
    })

    it('counts conflicts that no operation left, and shows nothing without any', () => {
        expect(operationBannerText(null, 2)).toEqual({ title: 'Conflicts in 2 files', details: [] })
        expect(operationBannerText(null, 0)).toBeNull()
    })
})

describe('abortLossText', () => {
    it('counts the changed files when git recorded where it stopped', () => {
        expect(abortLossText({ ...rebase, changedSinceStopCount: 2 })).toBe(
            'The 2 files you changed since git stopped go back to how they were before the rebase.'
        )
        expect(abortLossText({ ...rebase, changedSinceStopCount: null })).toBe(
            'Files you changed since git stopped go back to how they were before the rebase.'
        )
    })
})

describe('stashLossText', () => {
    it('says a stash ends a merge, cherry-pick or revert', () => {
        expect(stashLossText('cherry-pick')).toEqual({
            title: 'Stash and end the cherry-pick?',
            body: 'Your changes go into the stash, and the cherry-pick ends without a commit.'
        })
    })

    it('says continuing a rebase would skip a commit', () => {
        expect(stashLossText('rebase').body).toContain('skip the commit git stopped at')
    })
})

describe('skipHoverText', () => {
    it('names the commit left out, and the merged branch on a merge', () => {
        expect(skipHoverText('034eac8', undefined)).toBe('Leaves out 034eac8 and continues the rebase')
        expect(skipHoverText('034eac8', 'side')).toBe(
            'Leaves out 034eac8, so nothing from side is merged, and continues the rebase'
        )
    })
})

describe('skipLossText', () => {
    it('counts the changed files when git recorded where it stopped', () => {
        expect(skipLossText(2)).toBe('What you changed in 2 files since git stopped will be lost.')
        expect(skipLossText(1)).toBe('What you changed in 1 file since git stopped will be lost.')
        expect(skipLossText(null)).toBe('What you changed since git stopped will be lost.')
    })
})
