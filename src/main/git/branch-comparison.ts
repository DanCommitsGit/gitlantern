import {
    comparedFilesRange,
    type BranchComparison,
    type ComparisonSummary
} from '../../shared/branch-comparison'
import { parseNameStatus } from './commit-files'
import { runGit, type GitRepository } from './run-git'

async function runRead(repository: GitRepository, gitArguments: string[]): Promise<string> {
    const result = await runGit({ ...repository, gitArguments: ['--no-optional-locks', ...gitArguments] })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return result.stdout.toString()
}

// Null when the compared branch no longer exists.
export async function readComparisonSummary(
    repository: GitRepository,
    comparison: BranchComparison
): Promise<ComparisonSummary | null> {
    const branchCheck = await runGit({
        ...repository,
        gitArguments: [
            '--no-optional-locks',
            'rev-parse',
            '--verify',
            '--quiet',
            '--end-of-options',
            `${comparison.branchName}^{commit}`
        ]
    })
    if (branchCheck.exitCode !== 0) return null

    const range = comparedFilesRange(comparison)
    // Prints the count only in the base, then the count only in the branch.
    const counts = await runRead(repository, [
        'rev-list',
        '--left-right',
        '--count',
        '--end-of-options',
        range
    ])
    const [onlyInBaseCount, onlyInBranchCount] = counts.trim().split(/\s+/).map(Number)
    const nameStatus = await runRead(repository, [
        'diff',
        '--name-status',
        '-z',
        '--find-renames',
        '--end-of-options',
        range
    ])
    return { onlyInBaseCount, onlyInBranchCount, files: parseNameStatus(nameStatus) }
}
