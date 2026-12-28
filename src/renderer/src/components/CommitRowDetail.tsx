import type { Commit } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import { commitDateText } from '../date-text'
import { HighlightedText } from '../search/SearchHighlight'
import { RelativeTime } from './RelativeTime'

/** The age and short hash at the end of a commit's row. */
export function CommitRowDetail({ commit, now }: { commit: Commit; now: number }): React.JSX.Element {
    return (
        <span className="flex flex-none items-center gap-3 text-small text-ink-3">
            <RelativeTime
                className="centered-label -my-1 py-1"
                timestamp={Date.parse(commit.authorDate)}
                now={now}
                exactText={commitDateText(commit.authorDate, commit.committerDate)}
            />
            <span className="centered-label font-mono">
                <HighlightedText text={shortHashOf(commit.hash)} mode="prefix" />
            </span>
        </span>
    )
}
