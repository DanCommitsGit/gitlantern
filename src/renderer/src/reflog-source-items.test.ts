import { describe, expect, it } from 'vitest'
import { reflogSourceGroups, reflogSourceKey } from './reflog-source-items'

const namesByGroup = (query: string): [string, string[]][] =>
    reflogSourceGroups(query, ['main', 'fix/login'], ['origin/main']).map((group) => [
        group.value,
        group.items.map((item) => item.label)
    ])

describe('reflogSourceGroups', () => {
    it('lists HEAD, then local branches, then remote branches', () => {
        expect(namesByGroup('')).toEqual([
            ['', ['HEAD']],
            ['Branches', ['main', 'fix/login']],
            ['Remote branches', ['origin/main']]
        ])
    })

    it('finds a branch by part of its name', () => {
        expect(namesByGroup('login')).toEqual([['Matching', ['fix/login']]])
    })

    it('mixes local and remote matches', () => {
        const [[heading, names]] = namesByGroup('main')
        expect(heading).toBe('Matching')
        expect(names.toSorted()).toEqual(['main', 'origin/main'])
    })

    it('is empty when nothing matches', () => {
        expect(namesByGroup('zzzz')).toEqual([])
    })

    it('tells a local branch from a remote branch with the same name', () => {
        const items = reflogSourceGroups('', ['origin/main'], ['origin/main']).flatMap((group) => group.items)
        expect(new Set(items.map(reflogSourceKey)).size).toBe(items.length)
    })
})
