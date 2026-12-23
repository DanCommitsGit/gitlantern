import { describe, expect, it } from 'vitest'
import type { RebaseList, RebaseListRow } from '../../shared/rebase-list'
import {
    effectsOf,
    foldedMessages,
    isEdited,
    listProblem,
    requestLines,
    runMessage,
    runsOf
} from './rebase-list-request'
import { rebaseListReducer, type RebaseListAction, type RebaseListState } from './rebase-list-state'

function row(hash: string, summary: string, parentHash: string, isMerge = false): RebaseListRow {
    return {
        hash,
        parentHashes: isMerge ? [parentHash, 'side'] : [parentHash],
        refs: [],
        subject: summary,
        body: '',
        authorName: 'Test Author',
        authorEmail: 'author@example.com',
        authorDate: '2026-01-01T00:00:00Z',
        committerDate: '2026-01-01T00:00:00Z',
        isMerge,
        leftOut: null,
        isAlreadyThere: false,
        message: { summary, description: '' }
    }
}

// Rows are given oldest first, and the list holds them newest first.
function listOf(oldestFirst: [string, string, boolean?][], extra: Partial<RebaseList> = {}): RebaseList {
    const rows = oldestFirst.map(([hash, summary, isMerge], index) =>
        row(hash, summary, index === 0 ? 'base' : oldestFirst[index - 1][0], isMerge)
    )
    return {
        headHash: rows.at(-1)!.hash,
        branchName: 'main',
        baseHash: 'base',
        rows: rows.reverse(),
        hasOlder: true,
        pushedTo: null,
        pushedHashes: [],
        keptBy: {},
        movableBranches: {},
        movesBranchesByDefault: false,
        placesFixups: true,
        onto: null,
        keepsMerges: true,
        leftOffCount: 0,
        ...extra
    }
}

const PLAIN: [string, string, boolean?][] = [
    ['a', 'One'],
    ['b', 'Two'],
    ['c', 'Three']
]

function opened(list = listOf(PLAIN)): RebaseListState {
    return rebaseListReducer(null, { type: 'loaded', list })!
}

function after(state: RebaseListState, ...actions: RebaseListAction[]): RebaseListState {
    return actions.reduce((current, action) => rebaseListReducer(current, action)!, state)
}

function summaries(state: RebaseListState): string[] {
    return requestLines(state).map((line) =>
        line.kind === 'merge' ? `merge ${line.commitHash}` : `${line.action} ${line.commitHash}`
    )
}

const message = (summary: string, description = ''): { summary: string; description: string } => ({
    summary,
    description
})

describe('rebaseListReducer', () => {
    it('opens with nothing changed', () => {
        const state = opened()
        expect(listProblem(state)).toEqual({ kind: 'unchanged' })
        expect(isEdited(state)).toBe(false)
        expect(state.shownHash).toBe('c')
    })

    it('counts fixups put in place as a change to start, but not as an edit', () => {
        const state = opened(
            listOf([
                ['a', 'One'],
                ['b', 'Two'],
                ['c', 'fixup! One']
            ])
        )
        expect(summaries(state)).toEqual(['pick a', 'fixup c', 'pick b'])
        expect(listProblem(state)).toBeNull()
        expect(isEdited(state)).toBe(false)
    })

    it('makes a typed Pick a Reword, and a Pick again with the original text', () => {
        const typed = after(opened(), { type: 'type-message', commitHash: 'b', message: message('Better') })
        expect(summaries(typed)).toEqual(['pick a', 'reword b', 'pick c'])
        const restored = after(typed, { type: 'type-message', commitHash: 'b', message: message('Two') })
        expect(restored.lines[1]).toMatchObject({ action: 'pick' })
        expect(listProblem(restored)).toEqual({ kind: 'unchanged' })
    })

    it('keeps a chosen Reword, which is no change with the original message', () => {
        const state = after(
            opened(),
            { type: 'set-action', commitHashes: ['b'], action: 'reword' },
            { type: 'type-message', commitHash: 'b', message: message('Two') }
        )
        expect(state.lines[1]).toMatchObject({ action: 'reword' })
        expect(listProblem(state)).toEqual({ kind: 'unchanged' })
        expect(isEdited(state)).toBe(true)
    })

    it('puts a reworded message and the squashed one in the squash message', () => {
        const state = after(
            opened(),
            { type: 'type-message', commitHash: 'a', message: message('First') },
            { type: 'set-action', commitHashes: ['b'], action: 'squash' }
        )
        expect(runMessage(state, runsOf(state.lines)[0])).toEqual(message('First', 'Two'))
        expect(requestLines(state)[0]).toMatchObject({ message: message('First', 'Two') })
    })

    it('keeps a typed squash message as the run changes, and gives fixups no message', () => {
        const squashed = after(opened(), { type: 'set-action', commitHashes: ['b'], action: 'fixup' })
        expect(requestLines(squashed)[0]).toMatchObject({ action: 'pick', message: null })
        const typed = after(
            squashed,
            { type: 'type-squash-message', commitHash: 'a', message: message('Both') },
            { type: 'set-action', commitHashes: ['c'], action: 'squash' }
        )
        expect(requestLines(typed)[0]).toMatchObject({ message: message('Both') })
        expect(listProblem(typed)).toBeNull()
    })

    it("replaces the message with an amend! commit's text", () => {
        const list = listOf([
            ['a', 'One'],
            ['b', 'amend! One\n\nNew words']
        ])
        list.rows[0].message = message('amend! One', 'New words')
        expect(requestLines(opened(list))[0]).toMatchObject({ message: message('New words') })
    })

    it('gives a row that others go into the message its commit will have', () => {
        expect(foldedMessages(opened())).toEqual(new Map())
        const amended = listOf([
            ['a', 'One'],
            ['b', 'amend! One\n\nNew words']
        ])
        amended.rows[0].message = message('amend! One', 'New words')
        expect(foldedMessages(opened(amended))).toEqual(new Map([['a', message('New words')]]))
        const typed = after(
            opened(),
            { type: 'set-action', commitHashes: ['b'], action: 'squash' },
            { type: 'type-squash-message', commitHash: 'a', message: message('Both') }
        )
        expect(foldedMessages(typed)).toEqual(new Map([['a', message('Both')]]))
    })

    it('says which row has nothing to go into, or no summary', () => {
        const folded = after(opened(), { type: 'set-action', commitHashes: ['a'], action: 'fixup' })
        expect(listProblem(folded)).toEqual({ kind: 'nothing-to-fold-into', commitHash: 'a' })
        const empty = after(opened(), { type: 'type-message', commitHash: 'c', message: message(' ') })
        expect(listProblem(empty)).toEqual({ kind: 'no-summary', commitHash: 'c' })
    })

    it('steps picked rows without passing a merge', () => {
        const state = opened(
            listOf([
                ['a', 'One'],
                ['m', 'Merge', true],
                ['b', 'Two'],
                ['c', 'Three']
            ])
        )
        const down = after(state, { type: 'step', step: -1 })
        expect(down.lines.map((line) => line.commitHash)).toEqual(['a', 'm', 'c', 'b'])
        const further = after(down, { type: 'step', step: -1 })
        expect(further.lines.map((line) => line.commitHash)).toEqual(['a', 'm', 'c', 'b'])
    })

    it('moves picked rows together, keeping them inside their stretch', () => {
        const state = opened(
            listOf([
                ['m', 'Merge', true],
                ['a', 'One'],
                ['b', 'Two'],
                ['c', 'Three'],
                ['d', 'Four']
            ])
        )
        const moved = after(state, { type: 'move', commitHashes: ['d', 'b'], gap: 0 })
        expect(moved.lines.map((line) => line.commitHash)).toEqual(['m', 'b', 'd', 'a', 'c'])
    })

    it('adds older rows without losing edits', () => {
        const edited = after(opened(), { type: 'set-action', commitHashes: ['b'], action: 'drop' })
        const list = listOf([['z', 'Zero'], ...PLAIN])
        const longer = after(edited, { type: 'older', list })
        expect(summaries(longer)).toEqual(['pick z', 'pick a', 'drop b', 'pick c'])
        expect(isEdited(longer)).toBe(true)
    })

    // The oldest commit of `list` that gets a new hash after the actions, and whether it is pushed.
    function oldestChanged(...actions: RebaseListAction[]): [string | null, boolean] {
        const list = listOf(PLAIN, { pushedHashes: ['a'], pushedTo: 'origin' })
        const state = after(opened(list), ...actions)
        const { oldestChangedHash, pushed } = effectsOf(state, requestLines(state))
        return [oldestChangedHash, pushed !== null]
    }

    const set = (action: 'drop' | 'fixup', ...commitHashes: string[]): RebaseListAction => ({
        type: 'set-action',
        commitHashes,
        action
    })

    it('leaves the commits before a dropped one alone', () => {
        expect(oldestChanged(set('drop', 'b'))).toEqual(['b', false])
        expect(oldestChanged(set('drop', 'c'))).toEqual(['c', false])
    })

    it('offers no branch below a dropped commit', () => {
        const list = listOf(PLAIN, { movableBranches: { a: ['side'] } })
        const state = after(opened(list), set('drop', 'b'))
        expect(effectsOf(state, requestLines(state)).movableBranches).toEqual([])
    })

    it('counts the commit a fixup goes into, past dropped rows', () => {
        expect(oldestChanged(set('drop', 'b'), set('fixup', 'c'))).toEqual(['a', true])
        expect(oldestChanged(set('fixup', 'b'))).toEqual(['a', true])
    })

    it('starts a reorder or a reword at the first commit that differs', () => {
        expect(oldestChanged({ type: 'move', commitHashes: ['c'], gap: 1 })).toEqual(['b', false])
        expect(oldestChanged({ type: 'type-message', commitHash: 'b', message: message('Better') })).toEqual([
            'b',
            false
        ])
    })

    it('names what the changes touch', () => {
        const list = listOf(PLAIN, {
            pushedHashes: ['a', 'b'],
            pushedTo: 'origin',
            keptBy: { a: ['old'], b: ['old', 'side', 'v1'], c: ['v1'] },
            movableBranches: { b: ['side'] }
        })
        const state = after(opened(list), { type: 'set-action', commitHashes: ['c'], action: 'squash' })
        expect(effectsOf(state, requestLines(state))).toEqual({
            oldestChangedHash: 'b',
            changedCount: 2,
            pushed: { commitHash: 'b', remote: 'origin' },
            movableBranches: ['side'],
            keptBy: ['old', 'v1']
        })
    })
})
