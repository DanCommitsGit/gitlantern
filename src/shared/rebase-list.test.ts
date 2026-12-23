import { describe, expect, it } from 'vitest'
import { splitCommitMessage } from './commit-message'
import {
    groupRebaseLines,
    placeFixups,
    rebaseLineProblem,
    rebaseRunMessage,
    type RebaseAction,
    type RebaseLine
} from './rebase-list'

function line(action: RebaseAction, commitHash: string): RebaseLine {
    return { kind: 'commit', action, commitHash, message: null }
}

const merge: RebaseLine = { kind: 'merge', commitHash: 'm' }

describe('why a list cannot start', () => {
    it.each([
        ['a squash first', [line('squash', 'a'), line('pick', 'b')]],
        ['a fixup above only dropped commits', [line('drop', 'a'), line('fixup', 'b')]]
    ])('refuses %s', (_name, lines) => {
        expect(rebaseLineProblem(lines, 'base')).toBe('nothing-to-fold-into')
    })

    it('lets a squash fold into a merge', () => {
        expect(rebaseLineProblem([merge, line('squash', 'a')], 'base')).toBeNull()
    })

    it('refuses dropping every commit only when the list starts at the first one', () => {
        expect(rebaseLineProblem([line('drop', 'a')], null)).toBe('no-commits')
        expect(rebaseLineProblem([line('drop', 'a')], 'base')).toBeNull()
    })
})

it('groups folded and dropped lines with the commit before them', () => {
    const grouped = groupRebaseLines([
        line('drop', 'a'),
        line('pick', 'b'),
        line('drop', 'c'),
        line('fixup', 'd'),
        merge
    ])

    expect(grouped.leadingDroppedHashes).toEqual(['a'])
    expect(grouped.runs).toEqual([
        { target: line('pick', 'b'), folded: [line('fixup', 'd')], droppedHashes: ['c'] },
        { target: merge, folded: [], droppedHashes: [] }
    ])
})

describe('the message of a squashed run', () => {
    const messages: Record<string, string> = { a: 'A', b: 'squash! A\n\nMore', c: 'C' }
    const messageOf = (commitHash: string): ReturnType<typeof splitCommitMessage> =>
        splitCommitMessage(messages[commitHash])

    it('leaves out the squash! line and every fixup', () => {
        const run = {
            target: line('pick', 'a'),
            folded: groupRebaseLines([line('pick', 'a'), line('squash', 'b'), line('fixup', 'c')]).runs[0]
                .folded
        }
        expect(rebaseRunMessage(run, messageOf)).toEqual({ summary: 'A', description: 'More' })
    })

    it('is null when only fixups fold in', () => {
        const run = groupRebaseLines([line('pick', 'a'), line('fixup', 'c')]).runs[0]
        expect(rebaseRunMessage(run, messageOf)).toBeNull()
    })
})

describe('placing fixups', () => {
    function rows(...messages: string[]): Parameters<typeof placeFixups>[0] {
        return messages.map((message, index) => ({
            hash: `${index}abcde`,
            message: splitCommitMessage(message),
            isMerge: message === 'Merge'
        }))
    }

    function placed(...messages: string[]): string[] {
        const all = rows(...messages)
        return placeFixups(all).map((placedLine) => {
            const { message } = all.find((row) => row.hash === placedLine.commitHash)!
            const action = placedLine.kind === 'commit' ? placedLine.action : 'merge'
            return `${action} ${message.summary}`
        })
    }

    it('moves fixups after their target, keeping their order', () => {
        expect(placed('A', 'B', 'fixup! A', 'squash! fixup! A')).toEqual([
            'pick A',
            'fixup fixup! A',
            'squash squash! fixup! A',
            'pick B'
        ])
    })

    it('matches a hash prefix and the start of a subject', () => {
        expect(placed('Alpha', 'B', 'fixup! 0abc', 'fixup! Alp')).toEqual([
            'pick Alpha',
            'fixup fixup! 0abc',
            'fixup fixup! Alp',
            'pick B'
        ])
    })

    it('leaves a commit whose target is above it or before a merge', () => {
        expect(placed('fixup! B', 'B', 'Merge', 'fixup! B')).toEqual([
            'pick fixup! B',
            'pick B',
            'merge Merge',
            'pick fixup! B'
        ])
    })

    it('gives the target the message of an amend! commit', () => {
        const [target, amend] = placeFixups(rows('A', 'amend! A\n\nBetter A\n\nWhy'))
        expect(target).toMatchObject({ message: { summary: 'Better A', description: 'Why' } })
        expect(amend).toMatchObject({ action: 'fixup', message: null })
    })
})

it('opens a copy as dropped, and places no fixup on one', () => {
    const rows = ['A', 'B', 'fixup! A'].map((summary) => ({
        hash: summary,
        message: { summary, description: '' },
        isMerge: false,
        isAlreadyThere: summary === 'A'
    }))

    expect(placeFixups(rows)).toEqual([line('drop', 'A'), line('pick', 'B'), line('pick', 'fixup! A')])
})
