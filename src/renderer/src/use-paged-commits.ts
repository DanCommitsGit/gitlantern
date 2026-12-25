import { useCallback, useEffect, useRef, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { Commit, CommitLogPage } from '../../shared/history-types'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

// The page holds at least `minimumCount` commits, or all the rest when there are fewer; 0 reads a normal page.
export type ReadCommitPage<Query> = (
    query: Query,
    skip: number,
    minimumCount: number
) => Promise<CommitLogPage>

export interface PagedCommits<Query> {
    // null until the first page arrives.
    commits: Commit[] | null
    // The query the listed commits were read with; null until the first page arrives.
    listedQuery: Query | null
    hasMore: boolean
    loadMore(): void
}

export function reportReadError(error: unknown): void {
    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.commitLog)
}

// Reads the commits again each time they are shown, `query` changes or `refreshCount` changes, so new commits appear.
// As many commits as were listed are read again, so the list doesn't shrink after more were loaded. `query` and
// `readPage` must keep their identity while they stay the same.
export function usePagedCommits<Query>(
    query: Query,
    readPage: ReadCommitPage<Query>,
    isShown: boolean,
    refreshCount: number,
    onRecord: (record: CommandRecord) => void,
    reportError: (error: unknown) => void = reportReadError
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
        readPage(query, 0, count).then(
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
                if (read === latestRead.current) reportError(error)
            }
        )
    }, [isShown, refreshCount, query, readPage, onRecord, reportError])

    const loadMore = useCallback(() => {
        if (commits === null || !hasMore || isLoadingMore.current) return
        const read = ++latestRead.current
        isLoadingMore.current = true
        readPage(query, commits.length, 0)
            .then(
                (page) => {
                    if (read !== latestRead.current) return
                    setCommits([...commits, ...page.commits])
                    listedCount.current = commits.length + page.commits.length
                    setHasMore(page.hasMore)
                    resolveNotifications(NOTIFICATION_SOURCES.commitLog)
                },
                (error) => {
                    if (read === latestRead.current) reportError(error)
                }
            )
            .finally(() => {
                if (read === latestRead.current) isLoadingMore.current = false
            })
    }, [commits, hasMore, query, readPage, reportError])

    return { commits, listedQuery, hasMore, loadMore }
}
