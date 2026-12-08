import type { FileChange } from './repository-types'

export interface BranchComparison {
    // The current branch, or HEAD when no branch is checked out.
    baseName: string
    branchName: string
}

// The commits only the branch has, only the base has, or both in one list.
export const COMPARED_COMMITS = ['only-in-branch', 'only-in-base', 'both'] as const

export type ComparedCommits = (typeof COMPARED_COMMITS)[number]

export interface ComparisonSummary {
    onlyInBaseCount: number
    onlyInBranchCount: number
    // What the branch changed since it split off from the base.
    files: FileChange[]
}

// `git log main..fix`, `git log fix..main` or `git log --left-right main...fix`, split into options and the range.
export function comparedLogArguments(
    { baseName, branchName }: BranchComparison,
    commits: ComparedCommits
): { options: string[]; range: string } {
    switch (commits) {
        case 'only-in-branch':
            return { options: [], range: `${baseName}..${branchName}` }
        case 'only-in-base':
            return { options: [], range: `${branchName}..${baseName}` }
        case 'both':
            return { options: ['--left-right'], range: `${baseName}...${branchName}` }
    }
}

// Three dots, so `git diff` compares the branch with the commit where it split off from the base.
export function comparedFilesRange({ baseName, branchName }: BranchComparison): string {
    return `${baseName}...${branchName}`
}
