import { useCallback, useEffect, useState } from 'react'
import type { RecentRepository, RecentRepositoryStatus } from '../../shared/gitlantern-api'

interface RecentRepositories {
    repositories: RecentRepository[]
    // Each status arrives on its own, so a slow repository doesn't hold up the rest of the list.
    statuses: Record<string, RecentRepositoryStatus>
    // The time the list was read; each row's "how long ago" is measured from it.
    readAt: number
    reload(): void
}

/**
 * The recent repositories and the status of each, read again whenever `isActive` turns on, `excludedPath` changes
 * or `reload` is called. The status of `excludedPath`, such as the open repository, isn't read.
 * `onFailure` must keep the same identity between renders.
 */
export function useRecentRepositories(
    isActive: boolean,
    excludedPath: string | null,
    onFailure: (error: unknown) => void
): RecentRepositories {
    const [repositories, setRepositories] = useState<RecentRepository[]>([])
    const [statuses, setStatuses] = useState<Record<string, RecentRepositoryStatus>>({})
    const [readCount, setReadCount] = useState(0)
    const [readAt, setReadAt] = useState(0)

    useEffect(() => {
        if (!isActive) return
        let isCurrent = true
        window.api.recentRepositories().then((recentRepositories) => {
            if (!isCurrent) return
            setRepositories(recentRepositories)
            setReadAt(Date.now())
            for (const repository of recentRepositories) {
                if (repository.path === excludedPath) continue
                window.api.readRecentRepositoryStatus(repository.path).then(
                    (status) =>
                        isCurrent && setStatuses((previous) => ({ ...previous, [repository.path]: status })),
                    (error: unknown) => console.error('Could not read a recent repository', error)
                )
            }
        }, onFailure)
        return () => {
            isCurrent = false
            setStatuses({})
        }
    }, [isActive, excludedPath, readCount, onFailure])

    const reload = useCallback(() => setReadCount((count) => count + 1), [])

    return { repositories, statuses, readAt, reload }
}
