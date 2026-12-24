import { describe, expect, it } from 'vitest'
import { isTypedHash, ontoGroups, placeKey, type OntoChoices } from './onto-picker-items'

const choices: OntoChoices = {
    stay: { baseHash: '437c4d3aaaa', summary: 'Add the form' },
    branches: [
        { name: 'login', ahead: 0, behind: 0, committedAt: 3, upstream: null, pullRemote: null },
        { name: 'main', ahead: 0, behind: 0, committedAt: 2, upstream: null, pullRemote: null }
    ] as OntoChoices['branches'],
    remoteBranches: [{ name: 'origin/main', committedAt: 9 }],
    tags: [
        { name: 'v1', commitHash: 'f', isAnnotated: false, subject: '', createdAt: 1, isOnRemote: null }
    ] as OntoChoices['tags'],
    currentBranchName: 'login',
    typedCommit: null,
    pickedCommit: null,
    picked: null
}

function shown(query: string, extra: Partial<OntoChoices> = {}): string[] {
    return ontoGroups(query, { ...choices, ...extra }).flatMap((group) => [
        group.value,
        ...group.items.map((item) => `${placeKey(item)}${item.isPicked ? ' picked' : ''}`)
    ])
}

describe('ontoGroups', () => {
    it('lists staying, then local branches but the current one, remote branches and tags', () => {
        expect(shown('')).toEqual([
            '',
            'stay picked',
            'Branches',
            'branch:main',
            'remoteBranch:origin/main',
            'Tags',
            'tag:v1'
        ])
    })

    it('hides staying when the search does not match it', () => {
        expect(shown('main', { picked: { kind: 'branch', name: 'main' } })).toEqual([
            'Matching',
            'branch:main picked',
            'remoteBranch:origin/main'
        ])
        expect(shown('437c')[1]).toBe('stay picked')
        expect(shown('form')).toEqual([])
    })

    it('adds the commit a typed hash names', () => {
        const typedCommit = { commitHash: 'abcd1234', shortHash: 'abcd123', summary: 'Fix it' }
        expect(shown('abcd', { typedCommit })).toEqual(['', 'commit:abcd1234'])
    })
})

describe('a commit picked by hash', () => {
    const pickedCommit = { commitHash: 'abcd1234ffff', shortHash: 'abcd123', summary: 'Fix it' }
    const extra = { pickedCommit, picked: { kind: 'commit' as const, name: pickedCommit.commitHash } }

    it('stays listed under staying, checked, and is found by its hash only', () => {
        expect(shown('', extra).slice(0, 3)).toEqual(['', 'stay', 'commit:abcd1234ffff picked'])
        expect(shown('abcd', extra)).toEqual(['', 'commit:abcd1234ffff picked'])
        expect(shown('main', extra)).not.toContain('commit:abcd1234ffff picked')
    })

    it('is listed once when the same hash is typed', () => {
        expect(shown('abcd', { ...extra, typedCommit: pickedCommit })).toEqual([
            '',
            'commit:abcd1234ffff picked'
        ])
    })
})

describe('isTypedHash', () => {
    it('takes 4 characters up to the length of a hash', () => {
        expect(
            ['abc', 'abcd', 'ABCD12', 'abcg', 'a'.repeat(41)].map((text) => isTypedHash(text, 40))
        ).toEqual([false, true, true, false, false])
        expect(isTypedHash('a'.repeat(64), 64)).toBe(true)
    })
})
