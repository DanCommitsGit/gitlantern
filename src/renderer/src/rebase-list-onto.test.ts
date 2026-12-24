import { describe, expect, it } from 'vitest'
import type { RebaseList, RebaseListRow, RebaseOnto } from '../../shared/rebase-list'
import { effectsOf, isEdited, listProblem, requestLines } from './rebase-list-request'
import {
    addedRows,
    rebaseListReducer,
    type RebaseListAction,
    type RebaseListState
} from './rebase-list-state'
import { addedText, removedText } from './rebase-list-text'

// A row written "hash" or "hash<parent", with what differs from an ordinary row.
function row(written: string, extra: Partial<RebaseListRow> = {}): RebaseListRow {
    const [hash, parentHash] = written.split('<')
    return {
        hash,
        parentHashes: extra.isMerge ? [parentHash, 'side'] : [parentHash],
        refs: [],
        subject: hash,
        body: '',
        authorName: 'Test Author',
        authorEmail: 'author@example.com',
        authorDate: '2026-01-01T00:00:00Z',
        committerDate: '2026-01-01T00:00:00Z',
        isMerge: false,
        leftOut: null,
        isAlreadyThere: false,
        message: { summary: hash, description: '' },
        ...extra
    }
}

// Rows are given oldest first, and the list holds them newest first.
function listOf(oldestFirst: RebaseListRow[], extra: Partial<RebaseList> = {}): RebaseList {
    return {
        headHash: 'c',
        branchName: 'login',
        baseHash: oldestFirst[0]?.parentHashes[0] ?? 'c',
        rows: oldestFirst.toReversed(),
        hasOlder: false,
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

function onto(name: string, oldestHash: string | null = null): RebaseOnto {
    return { kind: 'branch', name, commitHash: `${name}-tip`, oldestHash }
}

const stayed = (): RebaseList => listOf([row('b<a'), row('c<b')])
const ontoMain = (extra: Partial<RebaseList> = {}): RebaseList =>
    listOf([row('a<z'), row('b<a'), row('c<b')], { onto: onto('main'), ...extra })

function opened(list = stayed()): RebaseListState {
    return rebaseListReducer(null, { type: 'loaded', list })!
}

function after(state: RebaseListState, ...actions: RebaseListAction[]): RebaseListState {
    return actions.reduce((current, action) => rebaseListReducer(current, action)!, state)
}

const relisted = (list: RebaseList): RebaseListAction => ({ type: 'relisted', list })

const drop = (commitHash: string): RebaseListAction => ({
    type: 'set-action',
    commitHashes: [commitHash],
    action: 'drop'
})

function summaries(state: RebaseListState): string[] {
    return requestLines(state).map((line) =>
        line.kind === 'merge' ? `merge ${line.commitHash}` : `${line.action} ${line.commitHash}`
    )
}

describe('rebasing onto another place', () => {
    it('counts picking a place as a change, and clearing it as none', () => {
        const picked = after(opened(), relisted(ontoMain()))
        expect(isEdited(picked)).toBe(true)
        expect(listProblem(picked)).toBeNull()
        expect(addedRows(picked).map((added) => added.hash)).toEqual(['a'])

        const cleared = after(picked, relisted(stayed()))
        expect(isEdited(cleared)).toBe(false)
        expect(listProblem(cleared)).toEqual({ kind: 'unchanged' })
        expect(summaries(cleared)).toEqual(['pick b', 'pick c'])
    })

    it('brings back a row that went away with its action, message and place', () => {
        const state = after(
            opened(),
            relisted(ontoMain()),
            drop('a'),
            { type: 'type-message', commitHash: 'b', message: { summary: 'Better', description: '' } },
            relisted(stayed())
        )
        expect(summaries(state)).toEqual(['reword b', 'pick c'])
        expect(summaries(after(state, relisted(ontoMain())))).toEqual(['drop a', 'reword b', 'pick c'])
    })

    it('keeps a chosen order through picking and clearing', () => {
        const state = after(
            opened(),
            { type: 'click', commitHash: 'c', modifiers: { toggle: false, range: false }, shownOrder: ['c'] },
            { type: 'step', step: -1 },
            relisted(ontoMain()),
            relisted(stayed())
        )
        expect(summaries(state)).toEqual(['pick c', 'pick b'])
    })

    it('opens a copy as Drop until the place is cleared, and keeps what someone chose for it', () => {
        const copied = listOf([row('b<a', { isAlreadyThere: true }), row('c<b')], { onto: onto('main') })
        const state = after(opened(), relisted(copied))
        expect(summaries(state)).toEqual(['drop b', 'pick c'])
        expect(summaries(after(state, relisted(stayed())))).toEqual(['pick b', 'pick c'])

        const dropped = after(opened(), drop('b'), relisted(copied), relisted(stayed()))
        expect(summaries(dropped)).toEqual(['drop b', 'pick c'])
    })

    it('passes a merge that is left out, which is never part of the request', () => {
        const merged = listOf([row('b<a'), row('m<b', { isMerge: true, leftOut: 'merge' }), row('c<m')], {
            onto: onto('main'),
            keepsMerges: false
        })
        const state = after(
            opened(listOf([row('b<a'), row('m<b', { isMerge: true }), row('c<m')])),
            relisted(merged),
            { type: 'click', commitHash: 'c', modifiers: { toggle: false, range: false }, shownOrder: ['c'] },
            { type: 'step', step: -1 }
        )
        expect(state.lines.map((line) => line.commitHash)).toEqual(['b', 'c', 'm'])
        expect(summaries(state)).toEqual(['pick b', 'pick c'])
    })

    it('can move a branch forward with nothing to apply', () => {
        const empty = after(opened(), relisted(listOf([], { onto: onto('main') })))
        expect(empty.shownHash).toBeNull()
        expect(listProblem(empty)).toBeNull()
        expect(effectsOf(empty, []).changedCount).toBe(0)
    })

    it('has nothing to do onto the commit the branch is on', () => {
        const same = listOf([], { onto: { ...onto('main'), commitHash: 'c' } })
        expect(listProblem(after(opened(), relisted(same)))).toEqual({ kind: 'unchanged' })
    })

    it('warns about a pushed commit that is left out', () => {
        const state = after(
            opened(),
            relisted(ontoMain({ pushedHashes: ['a'], pushedTo: 'origin' })),
            relisted(listOf([row('b<a'), row('c<b')], { onto: onto('main', 'b'), leftOffCount: 1 }))
        )
        expect(effectsOf(state, requestLines(state)).pushed).toEqual({ commitHash: 'a', remote: 'origin' })
    })

    it('does not fold a listed row into another commit when it keeps a chosen order', () => {
        const stay = listOf(
            [row('b<a'), row('c<b', { message: { summary: 'fixup! a', description: '' } }), row('d<c')],
            {
                headHash: 'd'
            }
        )
        const wider = listOf([row('a<z'), ...stay.rows.toReversed()], { headHash: 'd', onto: onto('main') })
        const state = after(
            opened(stay),
            { type: 'click', commitHash: 'd', modifiers: { toggle: false, range: false }, shownOrder: ['d'] },
            { type: 'step', step: -1 },
            { type: 'step', step: -1 },
            relisted(wider)
        )
        expect(summaries(state)).toEqual(['pick a', 'pick d', 'pick b', 'pick c'])
        const again = after(state, relisted({ ...wider, onto: onto('other') }))
        expect(summaries(again)).toEqual(['pick a', 'pick d', 'pick b', 'pick c'])
    })

    it('keeps an action chosen for a row that already had it', () => {
        const state = after(
            opened(),
            relisted(listOf([row('b<a', { isAlreadyThere: true }), row('c<b')], { onto: onto('main') })),
            drop('b'),
            relisted(stayed())
        )
        expect(summaries(state)).toEqual(['drop b', 'pick c'])
    })

    it('keeps a chosen Pick after a message is typed and typed back', () => {
        const copied = listOf([row('b<a', { isAlreadyThere: true }), row('c<b')], { onto: onto('main') })
        const type = (summary: string): RebaseListAction => ({
            type: 'type-message',
            commitHash: 'b',
            message: { summary, description: '' }
        })
        const pick: RebaseListAction = { type: 'set-action', commitHashes: ['b'], action: 'pick' }
        const state = after(opened(), relisted(copied), pick, type('Better'), type('b'), relisted(copied))
        expect(summaries(state)).toEqual(['pick b', 'pick c'])
    })

    it('opens as before when the pick is cleared, with a fixup that Show older commits left as Pick', () => {
        const fixup = row('b<a', { message: { summary: 'fixup! a', description: '' } })
        const older = after(opened(listOf([fixup, row('c<b')])), drop('c'), {
            type: 'older',
            list: listOf([row('a<z'), fixup, row('c<b')])
        })
        const cleared = after(
            older,
            relisted(listOf([row('a<z'), fixup, row('c<b')], { onto: onto('main') })),
            relisted(listOf([row('a<z'), fixup, row('c<b')]))
        )
        expect(summaries(cleared)).toEqual(summaries(older))
    })

    it('keeps what was chosen for a row that Show older commits brings back', () => {
        const state = after(opened(), relisted(ontoMain()), drop('a'), relisted(stayed()), {
            type: 'older',
            list: listOf([row('a<z'), row('b<a'), row('c<b')])
        })
        expect(summaries(state)).toEqual(['drop a', 'pick b', 'pick c'])
    })

    it('brings back the edits of rows that were left out', () => {
        const state = after(
            opened(),
            relisted(ontoMain()),
            drop('a'),
            relisted(listOf([row('b<a'), row('c<b')], { onto: onto('main', 'b'), leftOffCount: 1 })),
            relisted(ontoMain())
        )
        expect(summaries(state)).toEqual(['drop a', 'pick b', 'pick c'])
    })

    it('keeps actions and a chosen order with merges left out and made again', () => {
        const rows = (leftOut: 'merge' | null): RebaseListRow[] => [
            row('b<a'),
            row('d<b'),
            row('m<d', { isMerge: true, leftOut }),
            row('c<m')
        ]
        const kept = listOf(rows(null), { onto: onto('main') })
        const flattened = listOf(rows('merge'), { onto: onto('main'), keepsMerges: false })
        const state = after(
            opened(listOf(rows(null))),
            relisted(flattened),
            { type: 'click', commitHash: 'd', modifiers: { toggle: false, range: false }, shownOrder: ['d'] },
            { type: 'step', step: -1 },
            drop('c'),
            relisted(kept)
        )
        expect(summaries(state)).toEqual(['pick d', 'pick b', 'merge m', 'drop c'])
        expect(summaries(after(state, relisted(flattened)))).toEqual(['pick d', 'pick b', 'drop c'])
    })

    it('words one commit and several', () => {
        expect([addedText(1), addedText(2)]).toEqual([
            '1 older commit was added',
            '2 older commits were added'
        ])
        expect([removedText(1, 'login'), removedText(2, 'login')]).toEqual([
            '1 older commit will be removed from login',
            '2 older commits will be removed from login'
        ])
    })

    it('ignores a reading of another branch', () => {
        const state = opened()
        expect(after(state, relisted(ontoMain({ branchName: 'other' })))).toBe(state)
    })
})
