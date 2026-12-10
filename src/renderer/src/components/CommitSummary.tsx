import type { Commit } from '../../../shared/history-types'
import { shortHashOf } from '../../../shared/short-hash'
import { TextTooltip } from './TextTooltip'

export function CommitSummary({ commit }: { commit: Commit }): React.JSX.Element {
    return (
        <div className="flex max-h-40 flex-none flex-col gap-1.5 overflow-auto border-b border-line p-3">
            <h2 className="text-head">{commit.subject}</h2>
            {commit.body !== '' && <p className="text-small whitespace-pre-wrap text-ink-2">{commit.body}</p>}
            <p className="text-small wrap-anywhere text-ink-2">
                <TextTooltip text={commit.authorEmail}>
                    <span className="cursor-help" tabIndex={0}>
                        {commit.authorName}
                    </span>
                </TextTooltip>
                ,{' '}
                {new Date(commit.authorDate).toLocaleString([], {
                    dateStyle: 'medium',
                    timeStyle: 'short'
                })}
            </p>
            <p className="font-mono text-code text-ink-3">
                <TextTooltip text={commit.hash}>
                    <span className="cursor-help" tabIndex={0}>
                        {shortHashOf(commit.hash)}
                    </span>
                </TextTooltip>
            </p>
        </div>
    )
}
