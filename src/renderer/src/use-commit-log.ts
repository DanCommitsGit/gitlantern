import { useCallback, useEffect, useRef, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { Commit, CommitLogPage, LogScope } from '../../shared/history-types'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

const SEARCH_DELAY_MILLISECONDS = 250

export interface CommitLog {
    scope: LogScope
    search: string
    // The search the listed commits were read with, which trails what is typed.
    appliedSearch: string
    // null until the first page arrives.
    commits: Commit[] | null
    // The scope and search the listed commits were read with; null until the first page arrives.
    listedQuery: { scope: LogScope; search: string } | null
    hasMore: boolean
    setScope(scope: LogScope): void
    setSearch(search: string): void
    loadMore(): void
}

function reportReadError(error: unknown): void {
    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitLog)
}

// Reads at least `count` commits, or all of them when there are fewer. The first page's record is kept.
async function readCommitsUpTo(scope: LogScope, search: string, count: number): Promise<CommitLogPage> {
    const firstPage = await window.api.readCommitLog(scope, search, 0)
    const commits = [...firstPage.commits]
    let hasMore = firstPage.hasMore
    while (hasMore && commits.length < count) {
        const page = await window.api.readCommitLog(scope, search, commits.length)
        commits.push(...page.commits)
        hasMore = page.hasMore
    }
    return { commits, hasMore, record: firstPage.record }
}

// Reads the log again each time it is shown and each time `refreshCount` changes, so new commits appear. As many
// commits as were listed are read again, so the list doesn't shrink after more were loaded.
export function useCommitLog(
    isShown: boolean,
    refreshCount: number,
    onRecord: (record: CommandRecord) => void
): CommitLog {
    const [scope, setScope] = useState<LogScope>('all-branches')
    const [search, setSearch] = useState('')
    const [appliedSearch, setAppliedSearch] = useState('')
    const [commits, setCommits] = useState<Commit[] | null>(null)
    const [listedQuery, setListedQuery] = useState<CommitLog['listedQuery']>(null)
    const [hasMore, setHasMore] = useState(false)
    // Counts the reads started, so a read that finishes after a newer one began is dropped.
    const latestRead = useRef(0)
    const isLoadingMore = useRef(false)
    // The scope and search last recorded, so showing the log again doesn't repeat the command.
    const recordedQuery = useRef<string | null>(null)
    // How many commits are listed for recordedQuery.
    const listedCount = useRef(0)

    useEffect(() => {
        const timer = setTimeout(() => setAppliedSearch(search.trim()), SEARCH_DELAY_MILLISECONDS)
        return () => clearTimeout(timer)
    }, [search])

    useEffect(() => {
        if (!isShown) return
        const read = ++latestRead.current
        const query = `${scope}\0${appliedSearch}`
        const count = recordedQuery.current === query ? listedCount.current : 0
        isLoadingMore.current = false
        readCommitsUpTo(scope, appliedSearch, count).then(
            (page) => {
                if (read !== latestRead.current) return
                setCommits(page.commits)
                setListedQuery({ scope, search: appliedSearch })
                listedCount.current = page.commits.length
                setHasMore(page.hasMore)
                resolveNotifications(NOTIFICATION_SOURCES.commitLog)
                if (page.record && recordedQuery.current !== query) onRecord(page.record)
                recordedQuery.current = query
            },
            (error) => {
                if (read === latestRead.current) reportReadError(error)
            }
        )
    }, [isShown, refreshCount, scope, appliedSearch, onRecord])

    const loadMore = useCallback(() => {
        if (commits === null || !hasMore || isLoadingMore.current) return
        const read = ++latestRead.current
        isLoadingMore.current = true
        window.api
            .readCommitLog(scope, appliedSearch, commits.length)
            .then(
                (page) => {
                    if (read !== latestRead.current) return
                    setCommits([...commits, ...page.commits])
                    listedCount.current = commits.length + page.commits.length
                    setHasMore(page.hasMore)
                    resolveNotifications(NOTIFICATION_SOURCES.commitLog)
                },
                (error) => {
                    if (read === latestRead.current) reportReadError(error)
                }
            )
            .finally(() => {
                if (read === latestRead.current) isLoadingMore.current = false
            })
    }, [commits, hasMore, scope, appliedSearch])

    return {
        scope,
        search,
        appliedSearch,
        commits,
        listedQuery,
        hasMore,
        setScope,
        setSearch,
        loadMore
    }
}
