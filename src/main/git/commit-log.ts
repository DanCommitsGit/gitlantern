import {
    comparedLogArguments,
    type BranchComparison,
    type ComparedCommits
} from '../../shared/branch-comparison'
import { formatCommand } from '../../shared/git-actions'
import type { Commit, CommitLogPage, CommitRef, LogScope } from '../../shared/history-types'
import { readPlaceCommit } from './rebase-place'
import { runGit, type GitRepository } from './run-git'
import { fuzzyFilter } from '../../shared/text-search'

export const COMMIT_PAGE_SIZE = 200

export const LOG_FIELDS = ['%H', '%P', '%D', '%an', '%ae', '%aI', '%cI', '%m', '%s', '%b']

export const SCOPE_ARGUMENTS: Record<LogScope, string[]> = {
    // Stashes are listed in the sidebar, not as commits. `--exclude` applies only to an `--all` after it.
    'all-branches': ['--exclude=refs/stash', '--all'],
    'this-branch': [],
    'first-parent': ['--first-parent']
}

// Reads the names `--decorate=full` prints, such as "HEAD -> refs/heads/main, tag: refs/tags/v1".
export function parseRefs(decoration: string): CommitRef[] {
    const refs: CommitRef[] = []
    for (const name of decoration.split(', ')) {
        if (name === 'HEAD') {
            refs.push({ kind: 'head', name: 'HEAD' })
        } else if (name.startsWith('HEAD -> refs/heads/')) {
            refs.push({ kind: 'head', name: name.slice('HEAD -> refs/heads/'.length) })
        } else if (name.startsWith('refs/heads/')) {
            refs.push({ kind: 'branch', name: name.slice('refs/heads/'.length) })
        } else if (name.startsWith('tag: refs/tags/')) {
            refs.push({ kind: 'tag', name: name.slice('tag: refs/tags/'.length) })
        } else if (name.startsWith('refs/remotes/') && !name.endsWith('/HEAD')) {
            refs.push({ kind: 'remote', name: name.slice('refs/remotes/'.length) })
        }
    }
    return refs
}

// One commit's LOG_FIELDS. In a `--left-right` log, `%m` is < for a commit only on the range's left and > for one only
// on its right.
export function commitOfFields(fields: string[], hasSides = false): Commit {
    const [
        hash,
        parents,
        decoration,
        authorName,
        authorEmail,
        authorDate,
        committerDate,
        mark,
        subject,
        body
    ] = fields
    return {
        hash,
        parentHashes: parents === '' ? [] : parents.split(' '),
        refs: parseRefs(decoration),
        subject,
        body: body.trim(),
        authorName,
        authorEmail,
        authorDate,
        committerDate,
        ...(hasSides ? { side: mark === '<' ? 'base' : 'branch' } : {})
    }
}

export function parseLog(logOutput: string, hasSides = false): Commit[] {
    const fields = logOutput.split('\0')
    const commits: Commit[] = []
    for (let start = 0; start + LOG_FIELDS.length <= fields.length; start += LOG_FIELDS.length) {
        commits.push(commitOfFields(fields.slice(start, start + LOG_FIELDS.length), hasSides))
    }
    return commits
}

// Commits whose hash starts with the search, or whose message or author loosely matches it, newest first.
function searchCommits(commits: Commit[], lowerCaseSearch: string): Commit[] {
    const looseMatches = new Set(
        fuzzyFilter(commits, lowerCaseSearch, ['subject', 'body', 'authorName', 'authorEmail'])
    )
    return commits.filter((commit) => commit.hash.startsWith(lowerCaseSearch) || looseMatches.has(commit))
}

interface LogRequest {
    // What you'd type, without the revisions.
    typedArguments: string[]
    revisions: string[]
    search: string
    skip: number
    // The page holds at least this many commits, so a list that grew past one page can be read again in one command.
    minimumCount: number
    hasSides: boolean
}

async function readLogPage(
    repository: GitRepository,
    { typedArguments, revisions, search, skip, minimumCount, hasSides }: LogRequest
): Promise<CommitLogPage> {
    const pageSize = Math.max(COMMIT_PAGE_SIZE, minimumCount)
    const lowerCaseSearch = search.trim().toLowerCase()
    const isSearching = lowerCaseSearch !== ''
    // shortcut: a search reads and loosely matches the whole log for every page, because git can't match the message,
    // author and hash in one command. Cache the log if large repositories feel slow.
    const pageArguments = isSearching ? [] : [`--skip=${skip}`, `--max-count=${pageSize + 1}`]
    const gitArguments = [
        '--no-optional-locks',
        ...typedArguments,
        // Parents never come before their children, which the graph relies on.
        '--topo-order',
        '--decorate=full',
        // log.showSignature would print gpg output into the parsed text.
        '--no-show-signature',
        `--format=${LOG_FIELDS.join('%x00')}`,
        '-z',
        ...pageArguments,
        ...(revisions.length === 0 ? [] : ['--end-of-options', ...revisions])
    ]

    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())

    const allCommits = parseLog(result.stdout.toString(), hasSides)
    const commits = isSearching ? searchCommits(allCommits, lowerCaseSearch).slice(skip) : allCommits

    return {
        commits: commits.slice(0, pageSize),
        hasMore: commits.length > pageSize,
        record:
            isSearching || skip > 0
                ? null
                : {
                      typedCommand: formatCommand([...typedArguments, ...revisions]),
                      ranCommand: formatCommand(gitArguments),
                      exactCommand: formatCommand(result.fullArguments),
                      differsFromTyped: true,
                      exitCode: 0,
                      output: '',
                      finishedAt: Date.now()
                  }
    }
}

export async function readCommitLog(
    repository: GitRepository,
    scope: LogScope,
    search: string,
    skip: number,
    minimumCount: number
): Promise<CommitLogPage> {
    return readLogPage(repository, {
        typedArguments: ['log', ...SCOPE_ARGUMENTS[scope]],
        revisions: [],
        search,
        skip,
        minimumCount,
        hasSides: false
    })
}

/** The commit that `revision` names to git, such as HEAD~1, a branch or a short hash, or null when it names none. */
export async function readRevisionCommit(
    repository: GitRepository,
    revision: string
): Promise<Commit | null> {
    const commitHash = await readPlaceCommit(repository, { kind: 'commit', name: revision })
    if (commitHash === null) return null
    const gitArguments = [
        '--no-optional-locks',
        'log',
        '-1',
        '--decorate=full',
        '--no-show-signature',
        `--format=${LOG_FIELDS.join('%x00')}`,
        '-z',
        '--end-of-options',
        commitHash
    ]
    const result = await runGit({ ...repository, gitArguments })
    if (result.exitCode !== 0) throw new Error(result.stderr.toString().trim())
    return parseLog(result.stdout.toString())[0] ?? null
}

export async function readComparedCommits(
    repository: GitRepository,
    comparison: BranchComparison,
    commits: ComparedCommits,
    skip: number,
    minimumCount: number
): Promise<CommitLogPage> {
    const { options, range } = comparedLogArguments(comparison, commits)
    return readLogPage(repository, {
        typedArguments: ['log', ...options],
        revisions: [range],
        search: '',
        skip,
        minimumCount,
        hasSides: commits === 'both'
    })
}
