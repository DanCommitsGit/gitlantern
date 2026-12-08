import { describe, expect, it } from 'vitest'
import { commitDateText, formatDateTime } from './date-text'

describe('commitDateText', () => {
    const authored = '2026-12-07T17:04:00Z'

    it('shows only the date when the commit was made at the same minute it was written', () => {
        expect(commitDateText(authored, '2026-12-07T17:04:30Z')).toBe(
            formatDateTime(Date.parse(authored) / 1000)
        )
    })

    it('shows both dates when the commit was made later, as after a rebase', () => {
        const committed = '2026-12-08T09:12:00Z'
        expect(commitDateText(authored, committed)).toBe(
            `Authored ${formatDateTime(Date.parse(authored) / 1000)}\n` +
                `Committed ${formatDateTime(Date.parse(committed) / 1000)}`
        )
    })
})
