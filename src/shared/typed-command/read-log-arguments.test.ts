import { describe, expect, it } from 'vitest'
import { leavesCommitsOut } from './read-log-arguments'

describe('leavesCommitsOut', () => {
    it.each([
        '--author=Dan',
        '--committer Dan',
        '--grep fix',
        '--since=2020-01-01',
        '--after 2020-01-01',
        '--until=2020-01-01',
        '--before 2020-01-01',
        '--merges',
        '--no-merges',
        '--min-parents=2',
        '--max-parents=1',
        '-Sword',
        '-G word',
        '--diff-filter=A',
        '--cherry-pick a...b',
        '--simplify-by-decoration',
        '--skip 2',
        '--follow app.txt',
        'main -- app.txt'
    ])('is true for %s', (text) => {
        expect(leavesCommitsOut(text.split(' '))).toBe(true)
    })

    it.each(['--all', 'main..fix', '--exclude --grep --all', '--first-parent -i'])(
        'is false for %s',
        (text) => {
            expect(leavesCommitsOut(text.split(' '))).toBe(false)
        }
    )
})
