import type { CommandRecord } from '../../../shared/command-record'
import type { Commit, CommitLogPage } from '../../../shared/history-types'

const MOST_COMMITS_LISTED = 200

export interface CommitList {
    // What the commits were read with.
    search: string
    commits: Commit[]
    // False when the search only matched loosely, so none of the commits should be picked without asking.
    hasExactMatch: boolean
}

function isExactMatch(commit: Commit, lowerCaseSearch: string): boolean {
    const text = [commit.subject, commit.body, commit.authorName, commit.authorEmail].join('\n').toLowerCase()
    return (
        commit.hash.startsWith(lowerCaseSearch) ||
        lowerCaseSearch.split(/\s+/).every((word) => text.includes(word))
    )
}

// Text that only means something to git, so commits that merely contain it aren't what was meant.
const REVISION_SYNTAX = /^(HEAD|@)$|[~^]|@\{/

// The commit git names by the search goes first, then exact matches, then loose ones, each group newest first.
function commitListOf(search: string, commits: Commit[], named: Commit | null): CommitList {
    if (named === null && REVISION_SYNTAX.test(search)) {
        return { search, commits: [], hasExactMatch: false }
    }
    const lowerCaseSearch = search.toLowerCase()
    const exact: Commit[] = []
    const loose: Commit[] = []
    if (named) exact.push(named)
    for (const commit of commits) {
        if (commit.hash === named?.hash) continue
        ;(isExactMatch(commit, lowerCaseSearch) ? exact : loose).push(commit)
    }
    const listed = [...exact, ...loose].slice(0, MOST_COMMITS_LISTED)
    return { search, commits: listed, hasExactMatch: exact.length > 0 }
}

interface CommitReaderOptions {
    readPage(search: string): Promise<CommitLogPage>
    // The commit git names by `revision`, such as HEAD~1.
    readNamedCommit(revision: string): Promise<Commit | null>
    onList(list: CommitList): void
    onRecord(record: CommandRecord): void
    onError(error: unknown): void
}

export interface CommitReader {
    // Reads the commits for `search`, unless that was the last search asked for.
    read(search: string): void
    // Drops the answers still to come.
    close(): void
    readonly hasRead: boolean
}

/** Reads commits for a search, passing on only the answer to the newest one. */
export function createCommitReader({
    readPage,
    readNamedCommit,
    onList,
    onRecord,
    onError
}: CommitReaderOptions): CommitReader {
    let latestRead = 0
    let requested: string | null = null
    return {
        read(search) {
            if (search === requested) return
            requested = search
            const read = ++latestRead
            // Only a single word is looked up as a revision, because a phrase is a search of messages.
            const isOneWord = search !== '' && !/\s/.test(search)
            const named = isOneWord ? readNamedCommit(search) : Promise.resolve(null)
            Promise.all([readPage(search), named]).then(
                ([page, namedCommit]) => {
                    if (read !== latestRead) return
                    onList(commitListOf(search, page.commits, namedCommit))
                    if (page.record) onRecord(page.record)
                },
                (error: unknown) => {
                    if (read !== latestRead) return
                    // So asking again reads again.
                    requested = null
                    onError(error)
                }
            )
        },
        close() {
            latestRead++
        },
        get hasRead() {
            return latestRead > 0
        }
    }
}
