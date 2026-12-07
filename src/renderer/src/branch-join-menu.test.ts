import { describe, expect, it } from 'vitest'
import { branchJoinMenuItems, type BranchJoinMenu } from './branch-join-menu'

const menu: BranchJoinMenu = {
    currentBranchName: 'main',
    hasCommits: true,
    isRunning: false,
    onMerge: () => {},
    onSquash: () => {},
    onRebase: () => {}
}

describe('branchJoinMenuItems', () => {
    it('offers merge, rebase and squash with the current branch named', () => {
        const items = branchJoinMenuItems('fix', menu)

        expect(items.map((item) => [item.label, item.preview?.typedCommand ?? null, item.disabled])).toEqual([
            ['Merge into main…', null, false],
            ['Rebase main onto fix', 'git rebase fix', false],
            ['Squash into main', 'git merge --squash fix', false]
        ])
    })

    it('gives the current branch no items', () => {
        expect(branchJoinMenuItems('main', menu)).toEqual([])
    })

    it('greys the items out when no branch is checked out', () => {
        const items = branchJoinMenuItems('fix', { ...menu, currentBranchName: null })

        expect(items[0].label).toBe('Merge into HEAD…')
        expect(items.every((item) => item.disabled)).toBe(true)
    })
})
