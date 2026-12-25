import { describe, expect, it } from 'vitest'
import type { TypedCommandState } from '../../../shared/typed-command/typed-command-state'
import { endWhileClosed, hasFailed } from './command-end'

const ended: TypedCommandState = {
    id: '1',
    text: 'git push',
    output: '',
    isCut: false,
    isRunning: false,
    exitCode: 1,
    wasStopped: false,
    waitsFor: null,
    onlyReads: false
}
const idle = { showOutput: 'on-failure', isDialogOpen: false, isInTextField: false } as const

describe('endWhileClosed', () => {
    it('forgets a command that worked or was stopped', () => {
        expect(endWhileClosed({ ...ended, exitCode: 0 }, idle)).toBe('forget')
        expect(endWhileClosed({ ...ended, exitCode: null, wasStopped: true }, idle)).toBe('forget')
    })

    it('opens the box for a failure', () => {
        expect(endWhileClosed(ended, idle)).toBe('open')
        expect(endWhileClosed({ ...ended, exitCode: null }, { ...idle, showOutput: 'while-running' })).toBe(
            'open'
        )
    })

    it.each([{ showOutput: 'when-asked' as const }, { isDialogOpen: true }, { isInTextField: true }])(
        'keeps the banner with %o',
        (situation) => {
            expect(endWhileClosed(ended, { ...idle, ...situation })).toBe('keep-banner')
        }
    )
})

describe('hasFailed', () => {
    const reading = { ...ended, onlyReads: true }

    it.each(['git grep nothing', 'git config --get missing'])(
        'takes exit 1 from %s, which printed nothing, as an answer',
        (text) => {
            expect(hasFailed({ ...reading, text })).toBe(false)
        }
    )

    it('takes exit 1 from a diff with --exit-code as an answer', () => {
        expect(hasFailed({ ...reading, text: 'git diff --exit-code', output: '-a' })).toBe(false)
    })

    it('counts other ends as failures', () => {
        expect(hasFailed({ ...reading, text: 'git log nope', output: 'error' })).toBe(true)
        expect(hasFailed({ ...reading, exitCode: 128 })).toBe(true)
        expect(hasFailed(ended)).toBe(true)
    })
})
