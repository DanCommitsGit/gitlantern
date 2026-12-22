import type { SquashDetails } from '../../../shared/rewrite-types'
import { shortHashOf } from '../../../shared/short-hash'
import { keptByText, SQUASH_EXPLANATION } from '../rewrite-text'
import { RewriteDialog, type RewriteDialogProps } from './RewriteDialog'

function CommitLine({ hash, summary }: { hash: string; summary: string }): React.JSX.Element {
    return (
        <li className="flex items-baseline gap-2">
            <span className="flex-none font-mono text-code text-ink-3">{shortHashOf(hash)}</span>
            <span className="min-w-0 truncate">{summary}</span>
        </li>
    )
}

export function SquashDialog(props: RewriteDialogProps): React.JSX.Element {
    const shortHash = shortHashOf(props.commitHash)
    return (
        <RewriteDialog<SquashDetails>
            {...props}
            readDetails={window.api.readSquashDetails}
            rewrite={window.api.squashCommit}
            title={(details) =>
                details === null
                    ? `Squash ${shortHash}`
                    : `Squash ${shortHash} into ${shortHashOf(details.previousHash)}`
            }
            header={(details) => (
                <ul className="flex flex-none flex-col gap-1">
                    <CommitLine hash={props.commitHash} summary={details.commitSummary} />
                    <CommitLine hash={details.previousHash} summary={details.previousSummary} />
                </ul>
            )}
            pushedWarning={(details, remote) =>
                `${shortHashOf(details.previousHash)} is already on ${remote}. Squashing into it will mean a force push.`
            }
            keptText={(keptBy) => keptByText(keptBy, 'commits')}
            canSubmitUnchanged
            submitLabel="Squash"
            explanation={SQUASH_EXPLANATION}
        />
    )
}
