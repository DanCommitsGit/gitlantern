import { describe, expect, it } from 'vitest'
import type { Commit } from '../../shared/history-types'
import { searchMoves, searchOldStashes } from './reflog-search'
import { listedMoves } from './reflog-text'

function commitOf(hash: string, subject: string): Commit {
    return {
        hash: hash.padEnd(40, '0'),
        parentHashes: [],
        refs: [],
        subject,
        body: '',
        authorName: 'Sam',
        authorEmail: 'sam@example.com',
        authorDate: '2026-01-01T00:00:00Z',
        committerDate: '2026-01-01T00:00:00Z'
    }
}

describe('searchMoves', () => {
    const moves = listedMoves(
        [
            {
                selector: 'HEAD@{0}',
                commit: commitOf('a1b2', 'Add readme'),
                message: 'reset: moving to HEAD~2',
                time: 2,
                branchName: 'main',
                isLost: false
            },
            {
                selector: 'HEAD@{1}',
                commit: commitOf('c3d4', 'Fix payments'),
                message: 'commit: Fix payments',
                time: 1,
                branchName: 'main',
                isLost: true
            }
        ],
        false
    )
    const messagesFor = (search: string): string[] =>
        searchMoves(moves, search).map(({ move }) => move.message)

    it.each([
        ['', ['reset: moving to HEAD~2', 'commit: Fix payments']],
        ['payments', ['commit: Fix payments']],
        ['Committed', ['commit: Fix payments']],
        ['moving to', ['reset: moving to HEAD~2']],
        ['c3d4', ['commit: Fix payments']],
        ['zzzzzzzz', []]
    ])('%o', (search, messages) => {
        expect(messagesFor(search)).toEqual(messages)
    })
})

describe('searchOldStashes', () => {
    it('matches a stash by its message', () => {
        const stashes = [
            commitOf('a1b2', 'On main: Half-done search box'),
            commitOf('c3d4', 'On main: Header')
        ]

        expect(searchOldStashes(stashes, 'search box')).toEqual([stashes[0]])
    })
})
