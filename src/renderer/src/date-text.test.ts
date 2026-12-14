import { describe, expect, it } from 'vitest'
import { commitDateText, formatDateTime } from './date-text'

describe('formatDateTime', () => {
    it('shows seconds and milliseconds', () => {
        expect(formatDateTime(new Date(2026, 10, 30, 17, 5, 9, 45).getTime())).toMatch(/:09[.,]045/)
    })
})

describe('commitDateText', () => {
    const authored = '2026-12-07T17:04:00Z'

    it('shows only the date when the commit was made at the same time it was written', () => {
        expect(commitDateText(authored, authored)).toBe(formatDateTime(Date.parse(authored)))
    })

    it('shows both dates when the commit was made later, as after a rebase', () => {
        const committed = '2026-12-08T09:12:00Z'
        expect(commitDateText(authored, committed)).toBe(
            `Authored ${formatDateTime(Date.parse(authored))}\n` +
                `Committed ${formatDateTime(Date.parse(committed))}`
        )
    })
})
