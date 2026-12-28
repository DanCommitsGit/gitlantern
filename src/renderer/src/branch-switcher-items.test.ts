import { describe, expect, it } from 'vitest'
import type { Branch, RemoteBranch } from '../../shared/repository-types'
import { switcherGroups } from './branch-switcher-items'

function branch(name: string, committedAt: number): Branch {
    return { name, ahead: 0, behind: 0, committedAt, upstream: null, pullRemote: null, pushRemote: null }
}

const branches: Branch[] = [branch('main', 300), branch('fix/old', 100), branch('fix/new', 200)]

const remoteBranches: RemoteBranch[] = [
    { name: 'origin/main', committedAt: 300 },
    { name: 'origin/fix/remote-only', committedAt: 150 }
]

function names(query: string): [string, string[]][] {
    return switcherGroups(query, branches, remoteBranches, 'main').map((group) => [
        group.value,
        group.items.map((item) => (item.kind === 'create' ? `create ${item.branchName}` : item.target.name))
    ])
}

describe('switcherGroups', () => {
    it('lists local then remote-only branches, newest first, without the current branch', () => {
        expect(names('')).toEqual([['Branches', ['fix/new', 'fix/old', 'origin/fix/remote-only']]])
    })

    it('offers to create the typed name and lists the branches that loosely match it', () => {
        expect(names(' FIX/ ')).toEqual([
            ['', ['create FIX/']],
            ['Matching', ['fix/new', 'fix/old', 'origin/fix/remote-only']]
        ])
    })

    it("doesn't offer to create a branch that already exists, and lists it first", () => {
        expect(names('fix/new')).toEqual([['Matching', ['fix/new', 'origin/fix/remote-only']]])
    })

    it('lists the best match first, even when another match is newer', () => {
        expect(names('fix/ol')[1]).toEqual(['Matching', ['fix/old', 'fix/new', 'origin/fix/remote-only']])
    })

    it('matches despite a missing letter', () => {
        expect(names('fix/nw')[1][1][0]).toBe('fix/new')
    })

    it('offers only to create when nothing matches', () => {
        expect(names('spike')).toEqual([['', ['create spike']]])
    })

    it.each([
        ['rename', ['main', 'fix/new', 'fix/old']],
        ['delete', ['fix/new', 'fix/old']],
        ['merge', ['fix/new', 'fix/old', 'origin/main', 'origin/fix/remote-only']]
    ] as const)('lists the branches to %s', (purpose, expected) => {
        const items = switcherGroups('', branches, remoteBranches, 'main', purpose)[0].items
        expect(items.map((item) => (item.kind === 'create' ? 'create' : item.target.name))).toEqual(expected)
    })

    it('lists every remote branch and offers no new branch when comparing', () => {
        const groups = switcherGroups('', branches, remoteBranches, 'main', 'compare')

        expect(
            groups.map((group) => [
                group.value,
                group.items.map((item) => (item.kind === 'create' ? 'create' : item.target.name))
            ])
        ).toEqual([['Branches', ['fix/new', 'fix/old', 'origin/main', 'origin/fix/remote-only']]])
        expect(switcherGroups('new-name', branches, remoteBranches, 'main', 'compare')).toEqual([])
    })
})
