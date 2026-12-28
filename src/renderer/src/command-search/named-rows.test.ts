import { describe, expect, it, vi } from 'vitest'
import type { Branch, Remote, RepositoryStatus, Stash, Tag } from '../../../shared/repository-types'
import type { BranchMenu } from '../branch-menu-items'
import { fetchPreview, pullPreview } from '../sync-previews'
import { syncStateOf } from '../sync-state'
import { commitButtonOf } from '../commit-button'
import { orderActions } from './action-order'
import { commitSearchActions } from './commit-steps'
import { commitFormActions, softResetAction, stagingActions } from './changes-actions'
import { addRemoteAction, cloneAction } from './repository-actions'
import { branchSearchActions, switchDetails, type BranchActionsState } from './branch-actions'
import { branchRemoteActions } from './branch-remote-actions'
import { findAction } from './find-action'
import { groupByHeading, matchActions, matchChoices } from './match-actions'
import { menuActions } from './menu-actions'
import { remoteSearchActions } from './remote-actions'
import type { SearchAction } from './search-action'
import { stashSearchActions } from './stash-actions'
import { pushDetails, syncSearchActions } from './sync-actions'
import { tagSearchActions } from './tag-actions'

const branch = (name: string, committedAt: number): Branch => ({
    name,
    ahead: 0,
    behind: 0,
    committedAt,
    upstream: name === 'main' ? 'origin/main' : null,
    pullRemote: name === 'main' ? 'origin' : null,
    pushRemote: 'origin'
})

const remote = (name: string, branchNames: string[]): Remote => ({
    name,
    url: `https://example.com/${name}.git`,
    connectionUrl: `https://example.com/${name}.git`,
    branches: branchNames.map((branchName) => ({ name: `${name}/${branchName}`, committedAt: 1 })),
    trackingBranchNames: []
})

const tag = (name: string): Tag => ({
    name,
    commitHash: 'b'.repeat(40),
    isAnnotated: false,
    subject: '',
    createdAt: 1,
    isOnRemote: null
})

const stash = (index: number, message: string): Stash => ({
    hash: String(index).repeat(40),
    index,
    message,
    branchName: 'main',
    authorName: 'A',
    authorEmail: 'a@example.com',
    authorDate: '2026-01-01T00:00:00Z',
    gitRestages: false
})

const branches = [branch('main', 3), branch('fix/login', 2), branch('feature/search', 1)]
const remotes = [remote('origin', ['main', 'fix/login']), remote('fork', ['main'])]

const status: RepositoryStatus = {
    branchName: 'main',
    hasCommits: true,
    headHash: 'a'.repeat(40),
    upstream: 'origin/main',
    remotes: ['origin', 'fork'],
    branchPushRemote: null,
    allBranchesPushRemote: null,
    unstaged: [],
    staged: [],
    operation: null,
    bisect: null
}

interface Repository {
    branches?: Branch[]
    remotes?: Remote[]
    isDiverged?: boolean
}

function branchState(repository: Repository = {}): BranchActionsState {
    const menu: BranchMenu = {
        currentBranchName: 'main',
        hasCommits: true,
        isRunning: false,
        isSwitching: false,
        branches: repository.branches ?? branches,
        remotes: repository.remotes ?? remotes,
        onMerge: vi.fn(),
        onSquash: vi.fn(),
        onRebase: vi.fn(),
        onCompare: vi.fn(),
        onSetUpstream: vi.fn(),
        onSetPushRemote: vi.fn(),
        onOpenGitSetting: vi.fn(),
        onSwitch: vi.fn(),
        onCreateFrom: vi.fn(),
        onRename: vi.fn(),
        onDelete: vi.fn()
    }
    return {
        menu,
        remoteBranches: menu.remotes.flatMap((each) => each.branches),
        lockReason: null,
        compareWith: vi.fn(),
        createBranch: vi.fn()
    }
}

function allActions(repository: Repository = {}): SearchAction[] {
    const state = branchState(repository)
    const sync = syncStateOf(
        status,
        state.menu.branches.map((each) =>
            repository.isDiverged && each.name === 'main' ? { ...each, ahead: 1, behind: 1 } : each
        )
    )
    const menuItems = menuActions({
        platform: 'win32',
        runnableCommands: [],
        labels: {},
        details: new Map([
            ['fetch', { preview: fetchPreview() }],
            ['pull', { preview: pullPreview(), ownName: sync.pullRemote }],
            ['push', pushDetails(sync, status.upstream)],
            ['switchBranch', switchDetails(state)]
        ]),
        runMenuItem: vi.fn()
    })
    const rows = [
        cloneAction(vi.fn()),
        addRemoteAction(false, null, vi.fn()),
        softResetAction(true, null, vi.fn()),
        ...commitFormActions({
            button: commitButtonOf({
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
            }),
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
        }),
        ...remoteSearchActions({
            urlRules: [],
            remotes: state.menu.remotes,
            isRunning: false,
            lockReason: null,
            fetch: vi.fn(),
            openEdit: vi.fn(),
            openRemove: vi.fn()
        }),
        ...stashSearchActions({
            stashes: [stash(0, 'half done'), stash(1, 'older work')],
            restagesStaged: false,
            isRunning: false,
            lockReason: null,
            show: vi.fn(),
            apply: vi.fn(),
            pop: vi.fn(),
            createBranch: vi.fn(),
            drop: vi.fn(),
            dropAll: vi.fn()
        }),
        ...tagSearchActions({
            tags: [tag('v1.2.0'), tag('v1.0.0')],
            remote: 'origin',
            isRunning: false,
            lockReason: null,
            showCommit: vi.fn(),
            push: vi.fn(),
            openDelete: vi.fn()
        }),
        ...branchSearchActions(state),
        ...commitSearchActions({
            actions: {
                headHash: 'a'.repeat(40),
                switchTo: vi.fn(),
                createBranch: vi.fn(),
                reset: vi.fn(),
                amend: vi.fn(),
                softResetLastCommit: vi.fn(),
                replay: vi.fn(),
                createTag: vi.fn(),
                copyText: vi.fn(),
                useMessage: vi.fn(),
                startFixup: vi.fn(),
                rewrite: { blockedReason: () => null, readBlock: vi.fn(), open: vi.fn() },
                interactiveRebase: vi.fn()
            },
            branchName: 'main',
            lockReason: null,
            showCommit: vi.fn(),
            onRecord: vi.fn()
        }),
        ...branchRemoteActions(state.menu, null),
        ...syncSearchActions({
            status,
            sync,
            canFetch: true,
            canPull: true,
            canPush: true,
            lockReason: null,
            fetchFrom: vi.fn(),
            pullFrom: vi.fn(),
            pushTo: vi.fn()
        })
    ]
    return orderActions(menuItems, rows)
}

// The label of the first row shown.
function firstRow(query: string): string {
    const { actions, matchMode } = matchActions(allActions(), query)
    if (matchMode === 'fuzzy') return 'nothing highlighted'
    return groupByHeading(actions)[0]?.items[0].label ?? 'no rows'
}

const labelsFor = (query: string, repository?: Repository): string[] =>
    matchActions(allActions(repository), query).actions.map((action) => action.label)

describe('matchActions with branches, remotes, tags and stashes', () => {
    it.each([
        ['push fork', 'Push once to fork'],
        ['git push fork', 'Push once to fork'],
        ['git push fork main', 'Push once to fork'],
        ['push origin', 'Push'],
        ['pull origin', 'Pull'],
        ['commit', 'Commit…'],
        ['git commit', 'Commit…'],
        ['git commit --amend', 'Amend last commit…'],
        ['git log', 'History'],
        ['git config', 'Git settings…'],
        ['add remote', 'Add remote…'],
        ['git remote add', 'Add remote…'],
        ['undo commit', 'Soft reset last commit'],
        ['--', 'Fetch'],
        ['add -A', 'Stage all'],
        ['upstream fork', 'Make main pull from fork/main'],
        ['git push', 'Push'],
        ['pull fork', 'Pull once from fork'],
        ['git pull', 'Pull'],
        ['fetch fork', 'Fetch from fork'],
        ['git fetch', 'Fetch'],
        ['fork', 'Fetch from fork'],
        ['merge fix', 'Merge fix/login into main…'],
        ['git merge fix/login', 'Merge fix/login into main…'],
        ['git merge origin/main', 'Merge origin/main into main…'],
        ['merge', 'Merge a branch into main…'],
        ['rebase', 'Rebase main onto a branch…'],
        ['git rebase fix', 'Rebase main onto fix/login'],
        ['git rebase -i', 'Interactive rebase…'],
        ['checkout fix', 'Switch to fix/login'],
        ['git switch fix/login', 'Switch to fix/login'],
        ['git checkout', 'Switch branch…'],
        ['fix', 'Switch to fix/login'],
        ['git branch -d fix', 'Delete fix/login…'],
        ['git branch -D fix', 'Delete fix/login…'],
        ['delete branch', 'Delete a branch…'],
        ['git branch -m fix', 'Rename fix/login…'],
        ['new branch fix', 'Create branch fix'],
        ['create branch fix', 'Create branch fix'],
        ['git branch fix', 'Create branch fix'],
        ['git switch -c fix', 'Create branch fix'],
        ['git checkout -b Fix', 'Create branch Fix'],
        ['git diff main fix', 'Compare main with fix/login'],
        ['tag', 'New tag…'],
        ['git tag', 'New tag…'],
        ['git tag -d v1.0.0', 'Delete tag v1.0.0…'],
        ['delete tag', 'Delete a tag…'],
        ['push tag', 'Push a tag…'],
        ['v1.2.0', 'Show v1.2.0'],
        ['older', 'Show older work'],
        ['stash', 'Stash changes…'],
        ['git stash', 'Stash changes…'],
        ['git stash pop', 'Pop half done'],
        ['git stash apply', 'Apply half done'],
        ['git stash drop', 'Drop half done…'],
        ['git remote remove fork', 'Remove fork…'],
        ['git push --force', 'no rows'],
        ['git merge --squash fix', 'Squash fix/login into main'],
        ['git merge --no-ff fix', 'no rows'],
        ['cherry-pick', 'Cherry-pick a commit…'],
        ['git cherry-pick', 'Cherry-pick a commit…'],
        ['cherry-pick login', 'Cherry-pick a commit matching "login"…'],
        ['git cherry-pick a1b2c3d', 'Cherry-pick a commit matching "a1b2c3d"…'],
        ['cherry-pick Fix the', 'Cherry-pick a commit matching "Fix the"…'],
        ['revert', 'Revert a commit…'],
        ['git revert a1b2c3d', 'Revert a commit matching "a1b2c3d"…'],
        ['git revert login', 'Revert a commit matching "login"…'],
        ['git revert --force login', 'no rows'],
        ['git reset --hard', 'Reset main to a commit…'],
        ['git reset a1b2c3d', 'Reset main to a commit matching "a1b2c3d"…'],
        ['git reset --hard a1b2c3d', 'Reset main to a commit matching "a1b2c3d"…'],
        ['git reset --soft HEAD~1', 'Soft reset last commit'],
        ['reword', 'Reword a commit…'],
        ['squash', 'Squash a branch into main…'],
        ['drop commit', 'Drop a commit…'],
        ['git show', 'Show a commit…'],
        ['git show v1.2.0', 'Show v1.2.0'],
        ['copy hash', "Copy a commit's hash…"],
        ['fixup', 'Fixup commit for…']
    ])('puts the right row first for %s', (query, expected) => {
        expect(firstRow(query)).toBe(expected)
    })

    it('leaves out the remote a plain push goes to', () => {
        expect(labelsFor('push origin')).not.toContain('Push once to origin')
    })

    it('lists only Switch, Fetch from and Show for a bare name', () => {
        expect(labelsFor('fix')).not.toContain('Merge fix/login into main…')
        expect(labelsFor('origin')).not.toContain('Push')
        expect(labelsFor('fork')).not.toContain('Remove fork…')
    })

    it('lists at most 8 rows of each action', () => {
        const many = Array.from({ length: 300 }, (_, index) => branch(`topic-${index}`, index))
        const labels = labelsFor('merge topic', { branches: [branch('main', 1000), ...many] })
        expect(labels.filter((label) => label.startsWith('Merge topic-'))).toHaveLength(8)
    })

    it('keeps a long branch name whole', () => {
        const long = 'x'.repeat(200)
        const rows = labelsFor(`merge ${long}`, { branches: [branch('main', 2), branch(long, 1)] })
        expect(rows[0]).toBe(`Merge ${long} into main…`)
    })

    it('makes a create row for branch only after git', () => {
        expect(labelsFor('git branch fix')[0]).toBe('Create branch fix')
        expect(labelsFor('branch fix')).not.toContain('Create branch fix')
    })

    it('makes no create row for the name of a branch', () => {
        expect(labelsFor('new branch main')).not.toContain('Create branch main')
    })

    it('lists no step row without choices', () => {
        const rows = allActions({ branches: [branch('main', 1)], remotes: [remote('origin', [])] })
        const labels = rows.map((action) => action.label)
        expect(labels).not.toContain('Merge a branch into main…')
        expect(labels).not.toContain('Change where main pushes…')
    })

    it('lists no choice or typed row before anything is typed', () => {
        const labels = labelsFor('')
        expect(labels).toContain('Delete a branch…')
        expect(labels).not.toContain('Delete fix/login…')
        expect(labels).not.toContain('Create branch')
    })

    it('matches the choices of a picker by the name they show', () => {
        const merge = allActions().find((action) => action.id === 'merge-branch')
        const { actions } = matchChoices(merge!, 'fix')
        expect(actions.map((action) => action.label)).toEqual(['fix/login', 'origin/fix/login'])
    })

    it.each([
        ['merge-branch', '', 'Branches'],
        ['merge-branch', 'fix', 'Matching'],
        ['delete-tag', '', '']
    ])('heads the picker of %s, with %j typed, by %j', (id, query, heading) => {
        const step = allActions().find((action) => action.id === id)
        expect(matchChoices(step!, query).actions[0].heading).toBe(heading)
    })
})

const FORCE_PUSHES = ['git push --force', 'git push -f', 'git push --force-with-lease', 'force push']

describe('a force push', () => {
    it.each(FORCE_PUSHES)('finds Push for %s on a diverged branch', (query) => {
        const { actions, matchMode } = matchActions(allActions({ isDiverged: true }), query)
        expect(matchMode).toBe('words')
        expect(actions[0].label).toBe('Push')
        expect(actions[0].preview?.explanation).toBe(
            "Asks first, because origin/main has commits this branch doesn't"
        )
    })

    it.each(FORCE_PUSHES)('highlights nothing for %s on a branch that has not diverged', (query) => {
        const { actions, matchMode } = matchActions(allActions(), query)
        expect(actions.length === 0 || matchMode === 'fuzzy').toBe(true)
    })
})

describe('findAction', () => {
    it('finds a choice and a typed row, and nothing for a branch that is gone', () => {
        const actions = allActions()
        expect(findAction(actions, 'delete-branch-local:fix/login')?.label).toBe('fix/login')
        expect(findAction(actions, 'create-branch:fix')?.label).toBe('Create branch fix')
        const without = allActions({ branches: [branch('main', 1)] })
        expect(findAction(without, 'delete-branch-local:fix/login')).toBeUndefined()
    })
})
