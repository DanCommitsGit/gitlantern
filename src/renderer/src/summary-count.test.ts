import { describe, expect, it } from 'vitest'
import { summaryCount } from './summary-count'

describe('summaryCount', () => {
    it('shows nothing for an empty summary with no limit', () => {
        expect(summaryCount('', 'off')).toEqual({ text: '', hint: null, overLimit: false })
    })

    it('shows a plain count with no limit, however long the summary', () => {
        expect(summaryCount('x'.repeat(90), 'off')).toEqual({ text: '90', hint: null, overLimit: false })
    })

    it('shows the limit for an empty summary', () => {
        expect(summaryCount('', '50').text).toBe('0 / 50')
    })

    it('counts a summary of several lines as git log shows it, joined by spaces', () => {
        expect(summaryCount('First line\nsecond line', 'off').text).toBe('22')
    })

    it.each([
        ['50', 50, false],
        ['50', 51, true],
        ['72', 72, false],
        ['72', 73, true]
    ] as const)(
        'with a limit of %s, a summary of %i characters is over the limit: %s',
        (limit, length, over) => {
            const count = summaryCount('x'.repeat(length), limit)

            expect(count.text).toBe(`${length} / ${limit}`)
            expect(count.overLimit).toBe(over)
            expect(count.hint).toBe(`Many tools cut the summary short after ${limit} characters.`)
        }
    )
})
