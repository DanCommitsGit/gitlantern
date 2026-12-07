import type { StatusSummary } from '../../shared/gitlantern-api'
import { runGit, type GitRepository } from './run-git'

const SUMMARY_TIMEOUT_MILLISECONDS = 10_000

const CHANGE_ENTRY_PREFIXES = ['1 ', '2 ', 'u ', '? ']

export function parseStatusSummary(statusOutput: string): StatusSummary {
    const summary: StatusSummary = { branchName: null, hasChanges: false, aheadCount: 0 }
    for (const entry of statusOutput.split('\0')) {
        if (entry.startsWith('# branch.head ')) {
            const branchName = entry.slice('# branch.head '.length)
            summary.branchName = branchName === '(detached)' ? null : branchName
        } else if (entry.startsWith('# branch.ab ')) {
            // "# branch.ab +2 -0": commits ahead of and behind the upstream.
            summary.aheadCount = Number(entry.split(' ')[2])
        } else if (CHANGE_ENTRY_PREFIXES.some((prefix) => entry.startsWith(prefix))) {
            summary.hasChanges = true
        }
    }
    return summary
}

/** The branch, whether there are uncommitted changes, and how many commits the upstream doesn't have yet. */
export async function readStatusSummary(repository: GitRepository): Promise<StatusSummary> {
    const result = await runGit({
        ...repository,
        gitArguments: ['--no-optional-locks', 'status', '--porcelain=v2', '--branch', '-z'],
        timeoutMilliseconds: SUMMARY_TIMEOUT_MILLISECONDS
    })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return parseStatusSummary(result.stdout.toString())
}
