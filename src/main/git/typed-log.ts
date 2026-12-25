import type { CommitLogPage } from '../../shared/history-types'
import { readLogArguments } from '../../shared/typed-command/read-log-arguments'
import type { TypedLogQuery } from '../../shared/typed-command/typed-log'
import { COMMIT_PAGE_SIZE, LOG_FIELDS, parseLog } from './commit-log'
import { runGit, type GitRepository } from './run-git'

/**
 * A page of the commits that `git log` with the query's arguments lists. Refuses arguments that readLogArguments
 * doesn't keep, such as --output.
 */
export async function readTypedLog(
    repository: GitRepository,
    { listArguments, limit, showsGraph }: TypedLogQuery,
    skip: number,
    minimumCount: number
): Promise<CommitLogPage> {
    const read = readLogArguments(listArguments)
    const isKept =
        read !== null &&
        read.limit === null &&
        read.graph === null &&
        read.listArguments.length === listArguments.length &&
        read.listArguments.every((argument, index) => argument === listArguments[index])
    if (!isKept) throw new Error("GitLantern can't list commits for these git log options")

    const pageSize = Math.max(COMMIT_PAGE_SIZE, minimumCount)
    // shortcut: every page reads the list from its start, because git applies `--skip` before -S, -G, --follow and
    // --diff-filter filter. Read on from the last commit if long lists feel slow.
    const count = Math.min(limit ?? Infinity, skip + pageSize + 1)
    const gitArguments = [
        '--no-optional-locks',
        'log',
        // Parents never come before their children, which the graph relies on.
        ...(showsGraph ? ['--topo-order'] : []),
        '--decorate=full',
        // log.showSignature would print gpg output into the parsed text.
        '--no-show-signature',
        `--format=${LOG_FIELDS.join('%x00')}`,
        '-z',
        `--max-count=${count}`,
        ...read.gitArguments
    ]
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const commits = parseLog(result.stdout.toString()).slice(skip)
    return { commits: commits.slice(0, pageSize), hasMore: commits.length > pageSize, record: null }
}
