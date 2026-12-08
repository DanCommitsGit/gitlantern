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
    onDelete: () => {}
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
            ['Switch to fix', 'git switch fix', false],
            ['Merge into main…', null, false],
            ['Rebase main onto fix', 'git rebase fix', false],
            ['Squash into main', 'git merge --squash fix', false],
            ['Compare with main', null, false],
            ['Create branch from fix…', null, false],
            ['Rename…', null, false],
            ['Copy name', null, false],
            ['Delete…', null, false]
        ])
    })

    it('greys out switching to and deleting the current branch, and leaves out the joins', () => {
        expect(summaryOf('main', menu)).toEqual([
            ['Switch to main', 'git switch main', true],
            ['Create branch from main…', null, false],
            ['Rename…', null, false],
            ['Copy name', null, false],
            ['Delete…', null, true]
        ])
    })

    it('sets Delete… apart from the items above it', () => {
        const groupStarts = branchMenuItems('fix', menu).filter((item) => item.startsGroup)
        expect(groupStarts.map((item) => item.label)).toEqual(['Delete…'])
    })

    it('greys out switching while a switch runs', () => {
        expect(branchMenuItems('fix', { ...menu, isSwitching: true })[0].disabled).toBe(true)
    })

    it('switches to the local branch', () => {
        const onSwitch = vi.fn()
        branchMenuItems('fix', { ...menu, onSwitch })[0].onSelect?.()
        expect(onSwitch).toHaveBeenCalledWith({ name: 'fix', isRemote: false })
    })
})
