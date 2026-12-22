import { describe, expect, it } from 'vitest'
import type { CommitRequest } from '../../shared/commit-options'
import type { Operation } from '../../shared/repository-types'
import { commitButtonOf, type CommitButtonState } from './commit-button'

const request: CommitRequest = {
    summary: 'Parse tags',
    description: '',
    amend: true,
    keepMessage: true,
    options: []
}

const state: CommitButtonState = {
    operation: { kind: 'rebase', pause: {} } as Operation,
    request,
    branchName: null,
    fixup: null,
    amendedHash: '723c017',
    stagedCount: 0,
    isCountingFiles: false,
    conflictCount: 0,
    hasUnstagedTrackedChanges: false,
    canCommit: true,
    hasSomethingToCommit: true,
    needsSummary: false
}

describe('commitButtonOf amending at a pause', () => {
    it('previews only the continue when the amend would change nothing', () => {
        expect(commitButtonOf(state)).toMatchObject({
            kind: 'amend-and-continue',
            label: 'Amend and continue',
            preview: { typedCommand: 'GIT_EDITOR=true git rebase --continue' }
        })
        expect(commitButtonOf({ ...state, stagedCount: 1 }).preview.typedCommand).toContain(
            'git commit --amend'
        )
    })

    it('only amends while changes are unstaged, or with --dry-run', () => {
        expect(commitButtonOf({ ...state, hasUnstagedTrackedChanges: true })).toMatchObject({
            kind: 'commit',
            label: 'Amend 723c017',
            hint: 'Stage or restore every change to continue.'
        })
        const dryRun = { ...request, options: [{ name: '--dry-run' }] }
        expect(commitButtonOf({ ...state, request: dryRun })).toMatchObject({
            kind: 'commit',
            label: 'Amend 723c017',
            hint: null
        })
    })
})
