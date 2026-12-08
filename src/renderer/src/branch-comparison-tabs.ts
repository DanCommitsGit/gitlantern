import {
    comparedFilesRange,
    comparedLogArguments,
    type BranchComparison,
    type ComparedCommits,
    type ComparisonSummary
} from '../../shared/branch-comparison'
import { formatCommand } from '../../shared/git-actions'
import type { ComparedCommitsStyle } from '../../shared/settings'
import type { CommandPreview } from './command-preview'

export type ComparisonTab = ComparedCommits | 'files'

export function comparisonTabs(style: ComparedCommitsStyle): ComparisonTab[] {
    return style === 'two-tabs' ? ['only-in-branch', 'only-in-base', 'files'] : ['both', 'files']
}

export function comparisonTabLabel(tab: ComparisonTab, { baseName, branchName }: BranchComparison): string {
    switch (tab) {
        case 'only-in-branch':
            return `Only in ${branchName}`
        case 'only-in-base':
            return `Only in ${baseName}`
        case 'both':
            return 'Commits'
        case 'files':
            return 'Files'
    }
}

export function comparisonTabCount(tab: ComparisonTab, summary: ComparisonSummary): number {
    switch (tab) {
        case 'only-in-branch':
            return summary.onlyInBranchCount
        case 'only-in-base':
            return summary.onlyInBaseCount
        case 'both':
            return summary.onlyInBaseCount + summary.onlyInBranchCount
        case 'files':
            return summary.files.length
    }
}

export function comparisonTabPreview(tab: ComparisonTab, comparison: BranchComparison): CommandPreview {
    const { baseName, branchName } = comparison
    if (tab === 'files') {
        return {
            typedCommand: formatCommand(['diff', comparedFilesRange(comparison)]),
            explanation: `Shows what ${branchName} changed since it split off from ${baseName}`
        }
    }
    const { options, range } = comparedLogArguments(comparison, tab)
    const explanations: Record<ComparedCommits, string> = {
        'only-in-branch': `Lists the commits on ${branchName} that ${baseName} doesn't have`,
        'only-in-base': `Lists the commits on ${baseName} that ${branchName} doesn't have`,
        both: `Lists the commits only one of ${baseName} and ${branchName} has`
    }
    return { typedCommand: formatCommand(['log', ...options, range]), explanation: explanations[tab] }
}

// What an empty tab says.
export function emptyComparisonTabText(
    tab: ComparisonTab,
    comparison: BranchComparison
): { title: string; message: string } {
    const { baseName, branchName } = comparison
    const titles: Record<ComparisonTab, string> = {
        'only-in-branch': `${baseName} has every commit in ${branchName}`,
        'only-in-base': `${branchName} has every commit in ${baseName}`,
        both: `${baseName} and ${branchName} have the same commits`,
        files: 'No files changed'
    }
    return {
        title: titles[tab],
        message:
            tab === 'files'
                ? `${branchName} has changed no files since it split off from ${baseName}.`
                : `${comparisonTabPreview(tab, comparison).typedCommand} lists nothing.`
    }
}
