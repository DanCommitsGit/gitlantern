import type { RecentRepository, RecentRepositoryStatus } from '../../../shared/gitlantern-api'
import { HighlightedText } from '../search/SearchHighlight'
import { RelativeTime } from './RelativeTime'

interface RecentRepositoryRowProps {
    repository: RecentRepository
    // Undefined while the status is being read.
    status: RecentRepositoryStatus | undefined
    // The time "how long ago" counts from, in milliseconds since 1970.
    now: number
}

export function RecentRepositoryRow({
    repository,
    status,
    now
}: RecentRepositoryRowProps): React.JSX.Element {
    const isMissing = status?.kind === 'missing'
    const summary = status?.kind === 'read' ? status.summary : null
    return (
        <>
            <span className="flex items-baseline gap-2">
                <span className={`min-w-0 grow truncate font-semibold ${isMissing ? 'text-ink-3' : ''}`}>
                    <HighlightedText text={repository.name} />
                </span>
                {repository.openedAt !== null && (
                    <RelativeTime
                        className="flex-none text-small text-ink-3"
                        timestamp={repository.openedAt}
                        now={now}
                    />
                )}
            </span>
            <span className="flex min-w-0 items-center gap-2 text-small">
                {isMissing && <span className="flex-none text-danger">Folder not found</span>}
                {summary !== null && (
                    <>
                        <span className="flex-none font-mono text-ink-2">
                            {summary.branchName ?? 'Detached HEAD'}
                        </span>
                        {summary.hasChanges && (
                            <span
                                className="size-1.75 flex-none rounded-full bg-lamp-fill"
                                role="img"
                                aria-label="Uncommitted changes"
                            />
                        )}
                        {summary.aheadCount > 0 && (
                            <span
                                className="flex-none font-mono text-ink-2"
                                aria-label={`${summary.aheadCount} commits not pushed`}
                            >
                                ↑{summary.aheadCount}
                            </span>
                        )}
                    </>
                )}
                <span className="min-w-0 truncate font-mono text-ink-3">{repository.path}</span>
            </span>
        </>
    )
}
