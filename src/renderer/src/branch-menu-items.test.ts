import { describe, expect, it, vi } from 'vitest'
import { branchMenuItems, type BranchMenu } from './branch-menu-items'

const menu: BranchMenu = {
    currentBranchName: 'main',
    hasCommits: true,
    isRunning: false,
    isSwitching: false,
    onMerge: () => {},
    onSquash: () => {},
    onRebase: () => {},
    onCompare: () => {},
    onSwitch: () => {},
    onCreateFrom: () => {},
    onRename: () => {},
    onDelete: () => {},
    branches: [
        {
            name: 'main',
            ahead: 0,
            behind: 0,
            committedAt: 0,
            upstream: 'origin/main',
            pullRemote: 'origin',
            pushRemote: 'origin'
        },
        {
            name: 'fix',
            ahead: 0,
            behind: 0,
            committedAt: 0,
            upstream: null,
            pullRemote: null,
            pushRemote: null
        }
    ],
    remotes: [],
    onSetUpstream: () => {},
    onSetPushRemote: () => {},
    onOpenGitSetting: () => {}
}

function summaryOf(branchName: string, branchMenu: BranchMenu): [string, string | null, boolean][] {
    return branchMenuItems(branchName, branchMenu).map((item) => [
        item.label,
        item.preview?.typedCommand ?? null,
        item.disabled ?? false
    ])
}

describe('branchMenuItems', () => {
    it('lists every item for another branch', () => {
        expect(summaryOf('fix', menu)).toEqual([
            ['Pull from', null, true],
            ['Push to', null, true],
            ['Switch to fix', 'git switch fix', false],
            ['Merge into main…', null, false],
            ['Rebase main onto fix', 'git rebase fix', false],
            ['Squash into main', 'git merge --squash --ff fix', false],
            ['Compare with main', null, false],
            ['Create branch from fix…', null, false],
            ['Rename…', null, false],
            ['Copy name', null, false],
            ['Delete…', null, false]
        ])
    })

    it('greys out switching to and deleting the current branch, and leaves out the joins', () => {
        expect(summaryOf('main', menu)).toEqual([
            ['Pull from', null, true],
            ['Push to', null, true],
            ['Switch to main', 'git switch main', true],
            ['Create branch from main…', null, false],
            ['Rename…', null, false],
            ['Copy name', null, false],
            ['Delete…', null, true]
        ])
    })

    it('sets the sync submenus and Delete… apart from the items between them', () => {
        const groupStarts = branchMenuItems('fix', menu).filter((item) => item.startsGroup)
        expect(groupStarts.map((item) => item.label)).toEqual(['Switch to fix', 'Delete…'])
    })

    it('greys out switching while a switch runs', () => {
        const switchItem = branchMenuItems('fix', { ...menu, isSwitching: true }).find((item) =>
            item.label.startsWith('Switch to')
        )
        expect(switchItem?.disabled).toBe(true)
    })

    it('switches to the local branch', () => {
        const onSwitch = vi.fn()
        branchMenuItems('fix', { ...menu, onSwitch })
            .find((item) => item.label.startsWith('Switch to'))
            ?.onSelect?.()
        expect(onSwitch).toHaveBeenCalledWith({ name: 'fix', isRemote: false })
    })
})
