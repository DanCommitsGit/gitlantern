import { describe, expect, it, vi } from 'vitest'
import type { RepositoryStatus, Operation } from '../../../shared/repository-types'
import { commitButtonOf } from '../commit-button'
import { orderActions } from './action-order'
import { commitFormActions, softResetAction, stagingActions } from './changes-actions'
import { groupByHeading, matchActions } from './match-actions'
import { menuActions } from './menu-actions'
import { abortRow, continueRow, runAgainRow } from './operation-search-actions'
import { addRemoteAction, cloneAction } from './repository-actions'
import type { SearchAction } from './search-action'

const status: RepositoryStatus = {
    branchName: 'main',
    hasCommits: true,
    headHash: 'a'.repeat(40),
    upstream: 'origin/main',
    remotes: ['origin'],
    branchPushRemote: null,
    allBranchesPushRemote: null,
    unstaged: [{ path: 'a.txt', status: 'M' }],
    staged: [{ path: 'b.txt', status: 'M' }],
    operation: null,
    bisect: null
}

const button = commitButtonOf({
    operation: null,
    request: { summary: '', description: '', amend: false, keepMessage: false, options: [] },
    branchName: 'main',
    fixup: null,
    amendedHash: null,
    stagedCount: 1,
    isCountingFiles: false,
    conflictCount: 0,
    hasUnstagedTrackedChanges: true,
    canCommit: false,
    hasSomethingToCommit: true,
    needsSummary: true
})

function actionsWhile(operationKind: Operation['kind'] | null): SearchAction[] {
    const menuItems = menuActions({
        platform: 'win32',
        runnableCommands: [],
        labels: {},
        details: new Map(),
        runMenuItem: vi.fn()
    })
    const operation = { kind: operationKind } as Operation
    const state = { isDisabled: false, note: null }
    const rows = [
        cloneAction(vi.fn()),
        addRemoteAction(false, null, vi.fn()),
        ...(operationKind === null
            ? []
            : [
                  abortRow('Stopped', operation, state, vi.fn()),
                  continueRow('Stopped', operation, state, vi.fn())
              ]),
        softResetAction(true, null, vi.fn()),
        ...commitFormActions({
            button,
            hasSomethingToCommit: true,
            conflictCount: 0,
            isStepRunning: false,
            stepBlockedReason: null,
            lockReason: null,
            isAmendDisabled: false,
            focusSummary: vi.fn(),
            amend: vi.fn()
        }),
        ...stagingActions({
            status,
            lockReason: null,
            stageAll: vi.fn(),
            unstageAll: vi.fn(),
            restoreAll: vi.fn()
        })
    ]
    return orderActions(menuItems, rows)
}

// The label of the first row shown.
function firstRow(query: string, operationKind: Operation['kind'] | null = null): string {
    const { actions, matchMode } = matchActions(actionsWhile(operationKind), query)
    if (matchMode === 'fuzzy') return 'nothing highlighted'
    return groupByHeading(actions)[0]?.items[0].label ?? 'no rows'
}

describe('matchActions', () => {
    it.each([
        ['stage all', 'Stage all'],
        ['stage everything', 'Stage all'],
        ['git add .', 'Stage all'],
        ['git add -A', 'Stage all'],
        ['unstage', 'Unstage all'],
        ['discard changes', 'Restore all…'],
        ['git restore .', 'Restore all…'],
        ['commit', 'Commit…'],
        ['git commit', 'Commit…'],
        ['amend', 'Amend last commit…'],
        ['git commit --amend', 'Amend last commit…'],
        ['git commit --am', 'Amend last commit…'],
        ['--', 'Fetch'],
        ['undo commit', 'Soft reset last commit'],
        ['git reset --soft', 'Soft reset last commit'],
        ['add remote', 'Add remote…'],
        ['git remote add', 'Add remote…'],
        ['clone', 'Clone…'],
        ['git clone', 'Clone…'],
        ['push', 'Push'],
        ['git push', 'Push'],
        ['git fetch', 'Fetch'],
        ['git fetch --all', 'Fetch'],
        ['git rebase -i', 'Interactive rebase…'],
        ['git pull', 'Pull'],
        ['git stash', 'Stash changes…'],
        ['git tag', 'New tag…'],
        ['tag', 'New tag…'],
        ['git log', 'History'],
        ['git status', 'Changes'],
        ['git config', 'Git settings…'],
        ['git checkout', 'Switch branch…'],
        ['git switch', 'Switch branch…'],
        ['git push --force', 'no rows'],
        ['swich', 'nothing highlighted'],
        ['dark mode', 'Settings…']
    ])('puts the right row first for %s', (query, expected) => {
        expect(firstRow(query)).toBe(expected)
    })

    it.each([
        ['continue', 'merge', 'Continue'],
        ['git rebase --continue', 'rebase', 'Continue'],
        ['git merge --abort', 'merge', 'Abort merge']
    ] as const)('puts the right row first for %s', (query, operationKind, expected) => {
        expect(firstRow(query, operationKind)).toBe(expected)
    })

    it('finds Run again for git rebase --continue when the banner has no Continue', () => {
        const runAgain = runAgainRow('Stopped', 'npm test', { isDisabled: false, note: null }, vi.fn())
        const { actions } = matchActions([...actionsWhile(null), runAgain], 'git rebase --continue')
        expect(actions.map((action) => action.label)).toEqual(['Run again'])
    })

    it('lists the headings in browsing order when nothing is typed', () => {
        const { actions } = matchActions(actionsWhile('merge'), ' ')
        expect(groupByHeading(actions).map((group) => group.value)).toEqual([
            'Stopped',
            'Changes',
            'Repository',
            'Branch',
            'View',
            'File',
            'Edit',
            'Window',
            'Help'
        ])
        const repository = groupByHeading(actions).find((group) => group.value === 'Repository')
        expect(repository?.items.map((action) => action.label).slice(-2)).toEqual(['Add remote…', 'Clone…'])
        expect(repository?.items[0].label).toBe('Fetch')
    })

    it('lists the Switch rows for a misspelled word', () => {
        const { actions } = matchActions(actionsWhile(null), 'swich')
        expect(actions.map((action) => action.label)).toContain('Switch branch…')
    })
})
