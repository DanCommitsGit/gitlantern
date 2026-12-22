import { describe, expect, it } from 'vitest'
import { oneLineSummary, squashedMessage, pasteIntoSummary, splitCommitMessage } from './commit-message'

describe('splitCommitMessage', () => {
    it('splits a message without a description', () => {
        expect(splitCommitMessage('Summary\n')).toEqual({ summary: 'Summary', description: '' })
    })

    it('keeps every line before the first blank line in the summary', () => {
        expect(splitCommitMessage('First line\nsecond line\n\nBody\n\nMore\n')).toEqual({
            summary: 'First line\nsecond line',
            description: 'Body\n\nMore'
        })
    })

    it('treats a line of only spaces as blank', () => {
        expect(splitCommitMessage('Summary\n  \nBody')).toEqual({ summary: 'Summary', description: 'Body' })
    })

    it('reads Windows line endings and skips leading blank lines', () => {
        expect(splitCommitMessage('\r\n\r\nSummary\r\n\r\n\r\nBody\r\n')).toEqual({
            summary: 'Summary',
            description: 'Body'
        })
    })

    it('keeps the indent of the first description line', () => {
        expect(splitCommitMessage('Summary\n\n    code')).toEqual({
            summary: 'Summary',
            description: '    code'
        })
    })
})

describe('oneLineSummary', () => {
    it('joins the lines of a summary with spaces', () => {
        expect(oneLineSummary(' First line \n  second line\n')).toBe('First line second line')
    })
})

describe('pasteIntoSummary', () => {
    const empty = { summary: '', description: '' }

    it('leaves a paste without a blank line to the field', () => {
        expect(pasteIntoSummary(empty, 0, 0, 'First line\nsecond line')).toBeNull()
    })

    it('moves what follows the first blank line into the description', () => {
        expect(pasteIntoSummary(empty, 0, 0, 'Fix login\r\nfor guests\r\n\r\nBody')).toEqual({
            summary: 'Fix login\nfor guests',
            description: 'Body'
        })
    })

    it('replaces the selected text and keeps the rest of the summary', () => {
        expect(pasteIntoSummary({ summary: 'Fix XX now', description: '' }, 4, 6, 'login\n\nBody')).toEqual({
            summary: 'Fix login',
            description: 'Body now'
        })
    })

    it('puts the pasted description before the one already written', () => {
        expect(pasteIntoSummary({ summary: '', description: 'Written\n' }, 0, 0, 'Fix\n\nPasted')).toEqual({
            summary: 'Fix',
            description: 'Pasted\n\nWritten'
        })
    })
})

describe('squashedMessage', () => {
    it('keeps the earlier summary, and lists the later message after the earlier description', () => {
        const previous = { summary: 'Add store', description: 'For tags.' }

        expect(squashedMessage(previous, { summary: 'Fix store', description: 'It lost tags.' })).toEqual({
            summary: 'Add store',
            description: 'For tags.\n\nFix store\n\nIt lost tags.'
        })
        expect(
            squashedMessage({ summary: 'Add store', description: '' }, { summary: 'Fix', description: '' })
        ).toEqual({ summary: 'Add store', description: 'Fix' })
    })
})
