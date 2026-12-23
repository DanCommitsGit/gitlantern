import { describe, expect, it } from 'vitest'
import type { RebaseList, RebaseListRow } from '../../shared/rebase-list'
import { commandRows, requestCommands } from './rebase-list-commands'
import { effectsOf, isEdited, listProblem, requestLines } from './rebase-list-request'
import { rebaseListReducer, type RebaseListAction, type RebaseListState } from './rebase-list-state'

function row(hash: string, parentHash: string): RebaseListRow {
    return {
        hash,
        parentHashes: [parentHash],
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
        message: { summary: hash, description: '' }
    }
}

// Commits a, b and c, oldest first, all of them pushed.
const LIST: RebaseList = {
    headHash: 'c',
    branchName: 'main',
    baseHash: 'base',
    rows: [row('c', 'b'), row('b', 'a'), row('a', 'base')],
    hasOlder: true,
    pushedTo: 'origin',
    pushedHashes: ['a', 'b', 'c'],
    keptBy: {},
    movableBranches: {},
    movesBranchesByDefault: false,
    placesFixups: true,
    onto: null,
    keepsMerges: true,
    leftOffCount: 0
}

function after(...actions: RebaseListAction[]): RebaseListState {
    const opened = rebaseListReducer(null, { type: 'loaded', list: LIST })!
    return actions.reduce((state, action) => rebaseListReducer(state, action)!, opened)
}

function add(id: string, afterHash: string | null): RebaseListAction {
    return { type: 'add-command', id, command: id, afterHash }
}

// The rows as their hashes and command ids, oldest first.
function rows(state: RebaseListState): string[] {
    return commandRows(state.lines, state.commands).map((line) => line.commitHash)
}

const squash: RebaseListAction = { type: 'set-action', commitHashes: ['c'], action: 'squash' }
const dropB: RebaseListAction = { type: 'set-action', commitHashes: ['b'], action: 'drop' }

describe('a command in a list that is not started', () => {
    it('can be all that the list changes, and rewrites nothing', () => {
        const state = after({ type: 'set-command-after-every', command: 'npm test' })

        expect(listProblem(state)).toBeNull()
        expect(isEdited(state)).toBe(true)
        expect(effectsOf(state, requestLines(state))).toMatchObject({ changedCount: 0, pushed: null })
    })

    it('has to say something', () => {
        const state = after({ type: 'set-command-after-every', command: ' ' })

        expect(listProblem(state)).toEqual({ kind: 'empty-command' })
    })

    it('goes after the whole squash group of its commit', () => {
        const state = after(add('test', 'b'), squash)

        expect(rows(state)).toEqual(['a', 'b', 'c', 'test'])
    })

    it('neither runs nor counts as a change while its commit is dropped', () => {
        const state = after(add('test', 'b'), dropB)

        expect(requestCommands(state, requestLines(state)).placed).toEqual([])
        expect(commandRows(state.lines, state.commands)[2]).toMatchObject({ added: { isSkipped: true } })
    })

    it('moves with its commit', () => {
        const state = after(add('test', 'a'), { type: 'move', commitHashes: ['a'], gap: 3 })

        expect(rows(state)).toEqual(['b', 'c', 'a', 'test'])
    })

    it('is dragged to another commit, or before the oldest', () => {
        const state = after(add('test', 'a'))
        // The rows are a, test, b, c.
        expect(rows(after(add('test', 'a'), { type: 'move-command', id: 'test', gap: 3 }))).toEqual([
            'a',
            'b',
            'test',
            'c'
        ])
        const first = rebaseListReducer(state, { type: 'move-command', id: 'test', gap: 0 })!
        expect(first.commands[0].afterHash).toBeNull()
    })

    it('is dragged ahead of another command of the same commit', () => {
        const state = after(add('first', 'a'), add('second', 'b'), {
            type: 'move-command',
            id: 'second',
            gap: 1
        })

        expect(rows(state)).toEqual(['a', 'second', 'first', 'b', 'c'])
    })

    it('steps over a squash group as one place', () => {
        const step = (by: 1 | -1): RebaseListAction => ({ type: 'step-command', id: 'test', step: by })

        const down = after(add('test', 'a'), squash, step(1))
        expect(rows(down)).toEqual(['a', 'b', 'c', 'test'])
        expect(rows(rebaseListReducer(down, step(-1))!)).toEqual(['a', 'test', 'b', 'c'])
    })

    it('can be changed and removed', () => {
        const changed = after(add('test', 'a'), { type: 'type-command', id: 'test', command: 'npm run lint' })
        expect(changed.commands[0].command).toBe('npm run lint')

        const removed = rebaseListReducer(changed, { type: 'remove-command', id: 'test' })!
        expect(removed.commands).toEqual([])
        expect(removed.shownHash).toBe('a')
    })
})
