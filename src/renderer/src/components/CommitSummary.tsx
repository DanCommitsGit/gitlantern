import type { CommitMessage } from '../../../shared/commit-message'
import type { Commit } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import { commitDateText } from '../date-text'
import { RewordButton } from './RewordButton'
import { TextTooltip } from './TextTooltip'

interface CommitSummaryProps {
    commit: Commit
    // False for a stash.
    canReword: boolean
}

export function CommitSummary({ commit, canReword }: CommitSummaryProps): React.JSX.Element {
    return (
        <div className="flex max-h-40 flex-none flex-col gap-1.5 overflow-auto border-b border-line p-3">
            <div className="flex items-start gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <CommitMessageText summary={commit.subject} description={commit.body} />
                </div>
                {canReword && <RewordButton commitHash={commit.hash} />}
            </div>
            <CommitByline commit={commit} />
        </div>
    )
}

/** A commit message that can't be edited. */
export function CommitMessageText({ summary, description }: CommitMessage): React.JSX.Element {
    return (
        <>
            <h2 className="text-head wrap-anywhere">{summary}</h2>
            {description !== '' && (
                <p className="text-small wrap-anywhere whitespace-pre-wrap text-ink-2">{description}</p>
            )}
        </>
    )
}

/** A commit's author, date and short hash. */
export function CommitByline({ commit }: { commit: Commit }): React.JSX.Element {
    return (
        <>
            <p className="text-small wrap-anywhere text-ink-2">
                <TextTooltip text={commit.authorEmail}>
                    <span className="cursor-help" tabIndex={0}>
                        {commit.authorName}
                    </span>
                </TextTooltip>
                ,{' '}
                <TextTooltip text={commitDateText(commit.authorDate, commit.committerDate)}>
                    <span className="cursor-help" tabIndex={0}>
                        {new Date(commit.authorDate).toLocaleString([], {
                            dateStyle: 'medium',
                            timeStyle: 'short'
                        })}
                    </span>
                </TextTooltip>
            </p>
            <p className="font-mono text-code text-ink-3">
                <TextTooltip text={commit.hash}>
                    <span className="cursor-help" tabIndex={0}>
                        {shortHashOf(commit.hash)}
                    </span>
                </TextTooltip>
            </p>
        </>
    )
}
