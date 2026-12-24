import { describe, expect, it } from 'vitest'
import type { RebaseAction, RebaseListRow } from '../../shared/rebase-list'
import type { RemainingCommits, RemainingLine, RemainingStretch } from '../../shared/remaining-commits'
import type { Operation } from '../../shared/repository-types'
import type { ListEditAction } from './list-edit-state'
import { moveLinesToGap, stepLines } from './rebase-list-moves'
import {
    editedStoppedMessage,
    isRemainingChanged,
    openedRemaining,
    remainingProblem,
    remainingReducer,
    remainingRequest,
    withFormMessage,
    type RemainingList
} from './remaining-commits-state'
import { stopKeyOf } from './use-commit-message'

const message = (summary: string, description = ''): { summary: string; description: string } => ({
    summary,
    description
})

function row(hash: string): RebaseListRow {
    return {
        hash,
        parentHashes: ['parent'],
        refs: [],
        subject: `Subject ${hash}`,
        body: '',
        authorName: 'Test Author',
        authorEmail: 'author@example.com',
        authorDate: '2026-01-01T00:00:00Z',
        committerDate: '2026-01-01T00:00:00Z',
        isMerge: hash.startsWith('m'),
        leftOut: null,
        isAlreadyThere: false,
        message: message(`Subject ${hash}`)
    }
}

function commit(
    commitHash: string,
    action: RebaseAction = 'pick',
    typed: ReturnType<typeof message> | null = null
): RemainingLine {
    return { kind: 'commit', action, commitHash, message: typed }
}

const command: RemainingLine = { kind: 'command', id: 'line-4', text: 'exec npm test' }

function readOf(stretches: RemainingStretch[], extra: Partial<RemainingCommits> = {}): RemainingCommits {
    const hashes = stretches.flatMap(({ lines }) =>
        lines.flatMap((line) => (line.kind === 'command' ? [] : [line.commitHash]))
    )
    return {
        listId: 'first',
        branchName: 'login',
        stoppedAt: row('s'),
        stoppedMessage: null,
        stretches,
        rows: hashes.reverse().map(row),
        ...extra
    }
}

const PLAIN = readOf([{ lines: [commit('a'), command, commit('b')], canFoldFirst: true }])

function opened(read = PLAIN): RemainingList {
    return remainingReducer(null, { type: 'read', read })!
}

function after(remaining: RemainingList, ...actions: ListEditAction[]): RemainingList {
    return actions.reduce((current, action) => remainingReducer(current, action)!, remaining)
}

const set = (commitHash: string, action: RebaseAction): ListEditAction => ({
    type: 'set-action',
    commitHashes: [commitHash],
    action
})

const click = (commitHash: string): ListEditAction => ({
    type: 'click',
    commitHash,
    modifiers: { toggle: false, range: false },
    shownOrder: ['b', 'line-4', 'a', 's']
})

function request(remaining: RemainingList): ReturnType<typeof remainingRequest> {
    return remainingRequest(remaining.read, remaining.list)
}

describe('the list of remaining commits', () => {
    it('opens with the stopped commit oldest, the newest one selected and nothing to save', () => {
        const remaining = opened()
        expect(remaining.list.lines.map((line) => line.commitHash)).toEqual(['s', 'a', 'line-4', 'b'])
        expect(remaining.list.shownHash).toBe('b')
        expect(remainingProblem(remaining)).toEqual({ kind: 'unchanged' })
        expect(request(remaining).stretches).toEqual([PLAIN.stretches[0].lines])
        expect(request(remaining).stoppedMessage).toBeNull()
    })

    it('leaves the selection alone when a command is clicked, and only shows the stopped commit', () => {
        const remaining = opened()
        expect(after(remaining, click('line-4')).list).toEqual(remaining.list)
        const stopped = after(remaining, click('s')).list
        expect(stopped.shownHash).toBe('s')
        expect([...stopped.picked.items]).toEqual([])
    })

    it('moves a commit past a command but not past the stopped commit', () => {
        const stepped = after(opened(), click('a'), { type: 'step', step: 1 })
        expect(request(stepped).stretches[0]).toEqual([command, commit('a'), commit('b')])
        const down = after(opened(), click('a'), { type: 'step', step: -1 })
        expect(remainingProblem(down)).toEqual({ kind: 'unchanged' })
        const dragged = after(opened(), { type: 'move', commitHashes: ['b'], gap: 0 })
        expect(dragged.list.lines.map((line) => line.commitHash)).toEqual(['s', 'b', 'a', 'line-4'])
    })

    it('stops steps and drags at a stretch boundary that has no line of its own', () => {
        const { lines } = opened(
            readOf([
                { lines: [commit('a'), commit('b')], canFoldFirst: true },
                { lines: [commit('c'), commit('d')], canFoldFirst: false }
            ])
        ).list
        expect(stepLines(lines, new Set(['b']), 1)).toEqual(lines)
        expect(stepLines(lines, new Set(['c']), -1)).toEqual(lines)
        const hashes = moveLinesToGap(lines, new Set(['d']), 0).map((line) => line.commitHash)
        expect(hashes).toEqual(['s', 'a', 'b', 'd', 'c'])
    })

    it('squashes into the stopped commit, with its message', () => {
        const squashed = after(opened(), set('a', 'squash'))
        expect(request(squashed).stoppedMessage).toBeNull()
        const typed = after(squashed, {
            type: 'type-squash-message',
            commitHash: 's',
            message: message('Both')
        })
        expect(request(typed).stoppedMessage).toEqual(message('Both'))
        expect(remainingProblem(typed)).toBeNull()
        const blank = after(squashed, {
            type: 'type-squash-message',
            commitHash: 's',
            message: message(' ')
        })
        expect(remainingProblem(blank)).toEqual({ kind: 'no-summary', commitHash: 's' })
    })

    it('reports a first fold with nothing to go into, whatever an earlier stretch holds', () => {
        const remaining = opened(
            readOf([
                { lines: [commit('a')], canFoldFirst: true },
                { lines: [commit('c'), commit('d')], canFoldFirst: false }
            ])
        )
        expect(remainingProblem(after(remaining, set('c', 'fixup')))).toEqual({
            kind: 'nothing-to-fold-into',
            commitHash: 'c'
        })
        expect(remainingProblem(after(remaining, set('d', 'fixup')))).toBeNull()
    })

    it('squashes into the merge that starts a stretch only when git allows it', () => {
        const lines: RemainingLine[] = [{ kind: 'merge', commitHash: 'm' }, commit('a')]
        const allowed = after(opened(readOf([{ lines, canFoldFirst: true }])), set('a', 'fixup'))
        expect(remainingProblem(allowed)).toBeNull()
        const refused = after(opened(readOf([{ lines, canFoldFirst: false }])), set('a', 'fixup'))
        expect(remainingProblem(refused)).toEqual({ kind: 'nothing-to-fold-into', commitHash: 'a' })
    })

    it('lets every commit be dropped', () => {
        expect(remainingProblem(after(opened(), set('a', 'drop'), set('b', 'drop')))).toBeNull()
    })

    it('keeps the messages and rewords git listed', () => {
        const read = readOf(
            [
                {
                    lines: [
                        commit('a', 'reword', message('New a')),
                        commit('b', 'reword', message('b and c')),
                        commit('c', 'squash'),
                        commit('d', 'reword'),
                        commit('e')
                    ],
                    canFoldFirst: true
                }
            ],
            { stoppedMessage: message('Stopped and f') }
        )
        const remaining = opened(read)
        expect(isRemainingChanged(remaining)).toBe(false)
        const edited = after(remaining, set('e', 'drop'))
        expect(request(edited).stretches[0]).toEqual([
            ...read.stretches[0].lines.slice(0, 4),
            commit('e', 'drop')
        ])
    })

    it('sends a stopped message read from git while something still goes into the stopped commit', () => {
        const read = readOf([{ lines: [commit('a', 'fixup'), commit('b')], canFoldFirst: true }], {
            stoppedMessage: message('Both')
        })
        expect(request(opened(read)).stoppedMessage).toEqual(message('Both'))
        expect(request(after(opened(read), set('a', 'pick'))).stoppedMessage).toBeNull()
    })

    it('reads git again only into an unchanged list', () => {
        const moved = { ...PLAIN, listId: 'second' }
        const again = after(opened(), click('a'))
        expect(remainingReducer(again, { type: 'read', read: PLAIN })).toBe(again)
        expect(remainingReducer(again, { type: 'read', read: moved })!.list.shownHash).toBe('a')
        const changed = after(opened(), set('a', 'drop'))
        expect(remainingReducer(changed, { type: 'read', read: moved })).toBe(changed)
    })

    it('counts a chosen Reword with no message typed as no change', () => {
        expect(isRemainingChanged(after(opened(), set('a', 'reword')))).toBe(false)
        expect(openedRemaining(PLAIN, 'a').shownHash).toBe('a')
    })
})

describe("the commit form's edited message for the stopped commit", () => {
    const edited = { message: message('Edited in the form'), isAtPause: false }
    const editedAtPause = { ...edited, isAtPause: true }
    const squash = set('a', 'squash')
    const sent = (remaining: RemainingList): ReturnType<typeof remainingRequest> =>
        request(withFormMessage(remaining, edited))

    it('starts the message after a squash, and alone is no change', () => {
        expect(isRemainingChanged(opened(), edited)).toBe(false)
        expect(sent(opened()).stoppedMessage).toBeNull()
        expect(sent(after(opened(), squash)).stoppedMessage).toEqual(
            message('Edited in the form', 'Subject a')
        )
        expect(sent(after(opened(), set('a', 'fixup'))).stoppedMessage).toEqual(edited.message)
    })

    it('replaces a message read from git, but not one typed in the list', () => {
        const read = readOf([{ lines: [commit('a', 'squash')], canFoldFirst: true }], {
            stoppedMessage: message('Saved before')
        })
        expect(isRemainingChanged(opened(read), edited)).toBe(false)
        expect(sent(opened(read)).stoppedMessage).toEqual(edited.message)
        const typed = after(opened(read), {
            type: 'type-squash-message',
            commitHash: 's',
            message: message('Typed in the list')
        })
        expect(sent(typed).stoppedMessage).toEqual(message('Typed in the list'))
        expect(isRemainingChanged(typed, edited)).toBe(true)
    })

    it('keeps what is already squashed in when git is paused, where the form lacks it', () => {
        const read = readOf([{ lines: [commit('a', 'squash'), commit('b')], canFoldFirst: true }])
        expect(isRemainingChanged(opened(read), editedAtPause)).toBe(false)
        const dropped = after(opened(read), set('b', 'drop'))
        expect(request(withFormMessage(dropped, editedAtPause)).stoppedMessage).toEqual(
            message('Edited in the form', 'Subject a')
        )
        expect(request(withFormMessage(dropped, edited)).stoppedMessage).toEqual(edited.message)
    })

    const stop = (pause: boolean): Operation => ({
        kind: 'rebase',
        oursName: 'main',
        theirsName: 'login',
        stoppedAt: null,
        message: message(pause ? '' : 'Prepared'),
        changedSinceStopCount: 0,
        canSkip: false,
        hasEarlierWork: false,
        pause: pause
            ? { why: 'edit', isUntouched: true, canSplit: false, headMessage: message('Head') }
            : undefined
    })

    it('is taken from a form that differs from git, and at a pause only while amending', () => {
        expect(editedStoppedMessage(stop(false), false, message('Prepared'))).toBeNull()
        expect(editedStoppedMessage(stop(false), false, message('Edited'))).toEqual({
            message: message('Edited'),
            isAtPause: false
        })
        expect(editedStoppedMessage(stop(false), false, message(' '))).toBeNull()
        expect(editedStoppedMessage(stop(true), false, message('Edited'))).toBeNull()
        expect(editedStoppedMessage(stop(true), true, message('Head'))).toBeNull()
        expect(editedStoppedMessage(stop(true), true, message('Edited'))).toEqual({
            message: message('Edited'),
            isAtPause: true
        })
    })
})

describe('stopKeyOf at a pause', () => {
    const paused = (commitsLeft: number, stepsDone: number): Operation => ({
        kind: 'rebase',
        oursName: 'main',
        theirsName: 'login',
        stoppedAt: null,
        message: message(''),
        changedSinceStopCount: 0,
        canSkip: false,
        hasEarlierWork: false,
        commitsLeft,
        stepsDone,
        pause: {
            why: 'edit',
            isUntouched: true,
            canSplit: false,
            headMessage: message('')
        }
    })

    it('stays the same when the remaining commits are saved, and changes when git runs a line', () => {
        expect(stopKeyOf(paused(3, 1))).toBe(stopKeyOf(paused(2, 1)))
        expect(stopKeyOf(paused(3, 1))).not.toBe(stopKeyOf(paused(3, 2)))
    })
})
