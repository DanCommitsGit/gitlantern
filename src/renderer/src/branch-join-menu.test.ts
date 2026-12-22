import { describe, expect, it } from 'vitest'
import { branchJoinMenuItems, type BranchJoinMenu } from './branch-join-menu'

const menu: BranchJoinMenu = {
    currentBranchName: 'main',
    hasCommits: true,
    isRunning: false,
    onMerge: () => {},
    onSquash: () => {},
    onRebase: () => {},
    onCompare: () => {}
}

describe('branchJoinMenuItems', () => {
    it('offers merge, rebase, squash and compare with the current branch named', () => {
        const items = branchJoinMenuItems('fix', menu)

        expect(items.map((item) => [item.label, item.preview?.typedCommand ?? null, item.disabled])).toEqual([
            ['Merge into main…', null, false],
            ['Rebase main onto fix', 'git rebase fix', false],
            ['Squash into main', 'git merge --squash --ff fix', false],
            ['Compare with main', null, false]
        ])
    })

    it('gives the current branch no items', () => {
        expect(branchJoinMenuItems('main', menu)).toEqual([])
    })

    it('greys out merge, rebase and squash when no branch is checked out, and still compares with HEAD', () => {
        const items = branchJoinMenuItems('fix', { ...menu, currentBranchName: null })

        expect(items.map((item) => [item.label, item.disabled])).toEqual([
            ['Merge into HEAD…', true],
            ['Rebase HEAD onto fix', true],
            ['Squash into HEAD', true],
            ['Compare with HEAD', false]
        ])
    })

    it('greys out every item while the current branch has no commits', () => {
        const items = branchJoinMenuItems('fix', { ...menu, hasCommits: false })

        expect(items.every((item) => item.disabled)).toBe(true)
    })
})
