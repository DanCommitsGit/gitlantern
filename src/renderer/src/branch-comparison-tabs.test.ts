import { describe, expect, it } from 'vitest'
import {
    comparisonTabCount,
    comparisonTabLabel,
    comparisonTabPreview,
    comparisonTabs,
    emptyComparisonTabText
} from './branch-comparison-tabs'

const comparison = { baseName: 'main', branchName: 'fix' }
const summary = { onlyInBaseCount: 3, onlyInBranchCount: 5, files: [{ status: 'M' as const, path: 'a.txt' }] }

describe('comparison tabs', () => {
    it('labels and counts two tabs of commits and the files', () => {
        expect(
            comparisonTabs('two-tabs').map((tab) => [
                comparisonTabLabel(tab, comparison),
                comparisonTabCount(tab, summary),
                comparisonTabPreview(tab, comparison).typedCommand
            ])
        ).toEqual([
            ['Only in fix', 5, 'git log main..fix'],
            ['Only in main', 3, 'git log fix..main'],
            ['Files', 1, 'git diff main...fix']
        ])
    })

    it('puts both sides in one tab of commits', () => {
        expect(
            comparisonTabs('one-list').map((tab) => [
                comparisonTabLabel(tab, comparison),
                comparisonTabCount(tab, summary),
                comparisonTabPreview(tab, comparison).typedCommand
            ])
        ).toEqual([
            ['Commits', 8, 'git log --left-right main...fix'],
            ['Files', 1, 'git diff main...fix']
        ])
    })

    it('says which branch has every commit when a side has none', () => {
        expect(emptyComparisonTabText('only-in-base', comparison)).toEqual({
            title: 'fix has every commit in main',
            message: 'git log fix..main lists nothing.'
        })
    })
})
