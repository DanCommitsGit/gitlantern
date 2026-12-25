import { useCallback, useState } from 'react'
import type { CommandRecord } from '../../../shared/command-record'
import type { RepositoryStatus } from '../../../shared/repository-types'
import type { NewHashes } from '../../../shared/rewrite-types'
import type { TypedLogQuery } from '../../../shared/typed-command/typed-log'
import type { BranchMenu } from '../branch-menu-items'
import type { CommitMenuActions } from '../commit-menu-items'
import { errorMessage } from '../error-message'
import { useSettings } from '../settings/settings-context'
import type { TypedLogRequest } from '../typed-log-request'
import { useGraphColorRefs } from '../use-graph-color-refs'
import { usePagedCommits, type ReadCommitPage } from '../use-paged-commits'
import { CommitDetail } from './CommitDetail'
import { CommitListSplit } from './CommitListSplit'
import { CommitTable } from './CommitTable'
import { DiffMessage } from './DiffMessage'
import { TypedLogBar } from './TypedLogBar'

interface TypedLogViewProps {
    request: TypedLogRequest
    isShown: boolean
    status: RepositoryStatus
    /** The commits are read again each time this changes. */
    refreshCount: number
    // The hashes the last rewrite changed, so a selected commit that was rewritten stays selected.
    newHashes: NewHashes | null
    branchMenu: BranchMenu
    commitActions: CommitMenuActions
    onRecord(record: CommandRecord): void
    onClose(): void
}

// The list shows git's error itself, so no notification does.
const ignoreError = (): undefined => undefined

/** The commits a typed command chooses, in place of the log. */
export function TypedLogView({
    request,
    isShown,
    status,
    refreshCount,
    newHashes,
    branchMenu,
    commitActions,
    onRecord,
    onClose
}: TypedLogViewProps): React.JSX.Element {
    const { commitDetailPlace } = useSettings().settings
    const [error, setError] = useState<string | null>(null)
    const [selectedHash, setSelectedHash] = useState<string | null>(null)
    const [followedHashes, setFollowedHashes] = useState(newHashes)

    const readPage = useCallback<ReadCommitPage<TypedLogQuery>>(
        (query, skip, minimumCount) =>
            window.api.readTypedLog(query, skip, minimumCount).then(
                (page) => {
                    setError(null)
                    return page
                },
                (readError: unknown) => {
                    setError(errorMessage(readError))
                    throw readError
                }
            ),
        []
    )
    const { commits, hasMore, loadMore } = usePagedCommits(
        request.query,
        readPage,
        isShown,
        refreshCount,
        onRecord,
        ignoreError
    )
    const graphColorRefs = useGraphColorRefs(status)

    if (newHashes !== followedHashes) {
        setFollowedHashes(newHashes)
        if (selectedHash !== null) setSelectedHash(newHashes?.[selectedHash] ?? selectedHash)
    }
    const selectedCommit =
        error === null
            ? (commits?.find((commit) => commit.hash === selectedHash) ?? commits?.[0] ?? null)
            : null

    const list = (
        <>
            <TypedLogBar line={request.line} onClose={onClose} />
            {error === null ? (
                <CommitTable
                    commits={commits}
                    hasMore={hasMore}
                    loadMore={loadMore}
                    graph={
                        request.query.showsGraph
                            ? { isFirstParent: request.query.listArguments.includes('--first-parent') }
                            : null
                    }
                    colorRefs={graphColorRefs}
                    search={{ query: '', isFocused: false }}
                    sideNames={null}
                    selectedHash={selectedCommit?.hash ?? null}
                    uncommitted={null}
                    isCompact={commitDetailPlace === 'right'}
                    emptyMessage={<DiffMessage title="No commits match" />}
                    branchMenu={branchMenu}
                    commitActions={commitActions}
                    onSelect={setSelectedHash}
                />
            ) : (
                <DiffMessage title="git log failed" details={error} />
            )}
        </>
    )

    return (
        <CommitListSplit
            place={commitDetailPlace}
            separatorLabel="Resize commit list"
            list={list}
            detail={
                selectedCommit && <CommitDetail commit={selectedCommit} place={commitDetailPlace} canReword />
            }
        />
    )
}
