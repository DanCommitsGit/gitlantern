import { describe, expect, it } from 'vitest'
import type { Operation, Pause } from '../../shared/repository-types'
import { abortLossText, operationBannerText, skipText, skipLossText, stashLossText } from './operation-text'

const rebase: Operation = {
    kind: 'rebase',
    oursName: 'main',
    theirsName: 'feature/login',
    stoppedAt: { shortHash: 'a1b2c3d', summary: 'Add login form' },
    message: { summary: 'Add login form', description: '' },
    changedSinceStopCount: 0,
    canSkip: false,
    hasEarlierWork: false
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

    it('says commits are lost when some work came before', () => {
        expect(abortLossText({ ...rebase, hasEarlierWork: true })).toBe(
            'What you changed since the rebase started will be lost, commits included.'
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

describe('skipText', () => {
    it('names the commit left out, and the merged branch on a merge', () => {
        expect(skipText('034eac8', {})).toEqual({
            label: 'Skip commit',
            hover: 'Leaves out 034eac8 and continues the rebase',
            question: 'Skip 034eac8?'
        })
        expect(skipText('034eac8', { mergedName: 'side' }).hover).toBe(
            'Leaves out 034eac8, so nothing from side is merged, and continues the rebase'
        )
    })

    it("says at a merge's edits that the merge stays", () => {
        expect(skipText('034eac8', { isAtMergeEdits: true })).toEqual({
            label: 'Skip edits',
            hover: 'Keeps the new merge without the edits from 034eac8, and continues the rebase',
            question: 'Skip the edits from 034eac8?'
        })
    })
})

describe('skipLossText', () => {
    it('counts the changed files when git recorded where it stopped', () => {
        expect(skipLossText(2)).toBe('What you changed in 2 files since git stopped will be lost.')
        expect(skipLossText(1)).toBe('What you changed in 1 file since git stopped will be lost.')
        expect(skipLossText(null)).toBe('What you changed since git stopped will be lost.')
    })
})

describe('operationBannerText at a pause', () => {
    const paused = {
        isUntouched: true,
        canSplit: false,
        headMessage: { summary: '', description: '' }
    }
    const commit = { shortHash: '723c017', summary: 'Parse #tags' }
    const details = (pause: Pause, commitsLeft = 2): string[] | undefined =>
        operationBannerText({ ...rebase, stoppedAt: commit, pause, commitsLeft }, 0)?.details

    it('says why git paused and how many commits are left', () => {
        expect(details({ ...paused, why: 'edit' })).toEqual(['editing 723c017 Parse #tags', '2 commits left'])
        expect(details({ ...paused, why: 'before-commit', commit }, 1)).toEqual([
            'stopped before 723c017 Parse #tags',
            '1 commit left'
        ])
        expect(details({ ...paused, why: 'after-commit', commit }, 0)).toEqual([
            'stopped after 723c017 Parse #tags'
        ])
    })

    const command = {
        ...paused,
        why: 'command' as const,
        command: 'npm test',
        after: commit,
        isRescheduled: false
    }

    it.each([
        ['failed', 'npm test failed after 723c017 Parse #tags'],
        ['stopped', 'npm test was stopped after 723c017 Parse #tags'],
        ['unknown', 'stopped at npm test after 723c017 Parse #tags']
    ] as const)('names a command that %s', (outcome, text) => {
        expect(details({ ...command, outcome })).toEqual([text, '2 commits left'])
    })

    it('says what to do with the files a command changed, until there are none', () => {
        const stopped = { ...rebase, stoppedAt: commit, commitsLeft: 0 }
        const pause: Pause = { ...command, outcome: 'left-changes' }
        expect(operationBannerText({ ...stopped, pause }, 0, 2)?.details).toEqual([
            'npm test changed 2 files after 723c017 Parse #tags',
            'Commit or restore them to continue'
        ])
        expect(operationBannerText({ ...stopped, pause }, 0, 0)?.details).toEqual(['stopped after npm test'])
    })

    it('says which command is running and how far along the commands are', () => {
        const running = { command: { command: 'npm test', after: null, number: 2, count: 5 } }
        expect(operationBannerText({ ...rebase, running }, 0)?.details).toEqual([
            'Running npm test before the first commit',
            '2 of 5'
        ])
    })

    it('counts the commits left at a conflict too', () => {
        const stopped = { ...rebase, stoppedAt: commit, commitsLeft: 3 }
        expect(operationBannerText(stopped, 1)?.details).toEqual([
            'stopped at 723c017 Parse #tags',
            '1 file left',
            '3 commits left'
        ])
    })
})
