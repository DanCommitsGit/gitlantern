import { oneLineSummary } from '../../shared/commit-message'
import type { SummaryLimit } from '../../shared/settings'

export interface SummaryCount {
    text: string
    /** Says why the limit matters, or null when no limit is set. */
    hint: string | null
    overLimit: boolean
}

export function summaryCount(summary: string, limit: SummaryLimit): SummaryCount {
    const length = oneLineSummary(summary).length
    if (limit === 'off') return { text: length > 0 ? String(length) : '', hint: null, overLimit: false }
    return {
        text: `${length} / ${limit}`,
        hint: `Many tools cut the summary short after ${limit} characters.`,
        overLimit: length > Number(limit)
    }
}
