import { useEffect, useMemo, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import type { LogScope } from '../../shared/history-types'
import { usePagedCommits, type PagedCommits, type ReadCommitPage } from './use-paged-commits'

const SEARCH_DELAY_MILLISECONDS = 250

interface LogQuery {
    scope: LogScope
    search: string
}

export interface CommitLog extends PagedCommits<LogQuery> {
    scope: LogScope
    search: string
    // The search the listed commits were read with, which trails what is typed.
    appliedSearch: string
    setScope(scope: LogScope): void
    setSearch(search: string): void
}

const readLogPage: ReadCommitPage<LogQuery> = (query, skip, minimumCount) =>
    window.api.readCommitLog(query.scope, query.search, skip, minimumCount)

// Reads the log again each time it is shown and each time `refreshCount` changes, so new commits appear.
export function useCommitLog(
    isShown: boolean,
    refreshCount: number,
    onRecord: (record: CommandRecord) => void
): CommitLog {
    const [scope, setScope] = useState<LogScope>('all-branches')
    const [search, setSearch] = useState('')
    const [appliedSearch, setAppliedSearch] = useState('')
    const query = useMemo(() => ({ scope, search: appliedSearch }), [scope, appliedSearch])
    const pagedCommits = usePagedCommits(query, readLogPage, isShown, refreshCount, onRecord)

    useEffect(() => {
        const timer = setTimeout(() => setAppliedSearch(search.trim()), SEARCH_DELAY_MILLISECONDS)
        return () => clearTimeout(timer)
    }, [search])

    return { ...pagedCommits, scope, search, appliedSearch, setScope, setSearch }
}
