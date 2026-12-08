import { useCallback, useEffect, useRef, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { Commit, CommitLogPage } from '../../shared/history-types'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

export type ReadCommitPage<Query> = (query: Query, skip: number) => Promise<CommitLogPage>

export interface PagedCommits<Query> {
    // null until the first page arrives.
    commits: Commit[] | null
    // The query the listed commits were read with; null until the first page arrives.
    listedQuery: Query | null
    hasMore: boolean
    loadMore(): void
}

function reportReadError(error: unknown): void {
    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitLog)
}

// Reads at least `count` commits, or all of them when there are fewer. The first page's record is kept.
async function readCommitsUpTo<Query>(
    readPage: ReadCommitPage<Query>,
    query: Query,
    count: number
): Promise<CommitLogPage> {
    const firstPage = await readPage(query, 0)
    const commits = [...firstPage.commits]
    let hasMore = firstPage.hasMore
    while (hasMore && commits.length < count) {
        const page = await readPage(query, commits.length)
        commits.push(...page.commits)
        hasMore = page.hasMore
    }
    return { commits, hasMore, record: firstPage.record }
}

// Reads the commits again each time they are shown, `query` changes or `refreshCount` changes, so new commits appear.
// As many commits as were listed are read again, so the list doesn't shrink after more were loaded. `query` and
// `readPage` must keep their identity while they stay the same.
export function usePagedCommits<Query>(
    query: Query,
    readPage: ReadCommitPage<Query>,
    isShown: boolean,
    refreshCount: number,
    onRecord: (record: CommandRecord) => void
): PagedCommits<Query> {
    const [commits, setCommits] = useState<Commit[] | null>(null)
    const [listedQuery, setListedQuery] = useState<Query | null>(null)
    const [hasMore, setHasMore] = useState(false)
    // Counts the reads started, so a read that finishes after a newer one began is dropped.
    const latestRead = useRef(0)
    const isLoadingMore = useRef(false)
    // The query last recorded, so showing the commits again doesn't repeat the command.
    const recordedQuery = useRef<Query | null>(null)
    // How many commits are listed for recordedQuery.
    const listedCount = useRef(0)

    useEffect(() => {
        if (!isShown) return
        const read = ++latestRead.current
        const count = recordedQuery.current === query ? listedCount.current : 0
        isLoadingMore.current = false
        readCommitsUpTo(readPage, query, count).then(
            (page) => {
                if (read !== latestRead.current) return
                setCommits(page.commits)
                setListedQuery(query)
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
    }, [isShown, refreshCount, query, readPage, onRecord])

    const loadMore = useCallback(() => {
        if (commits === null || !hasMore || isLoadingMore.current) return
        const read = ++latestRead.current
        isLoadingMore.current = true
        readPage(query, commits.length)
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
    }, [commits, hasMore, query, readPage])

    return { commits, listedQuery, hasMore, loadMore }
}
