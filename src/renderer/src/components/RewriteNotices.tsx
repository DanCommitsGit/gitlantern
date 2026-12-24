import type { ReactNode } from 'react'
import { moveBranchesText, unlistedBranchesText } from '../rewrite-text'
import { TextTooltip } from './TextTooltip'

interface RewriteNoticesProps {
    // null when nothing to rewrite is on a remote.
    pushedWarning: string | null
    movableBranches: string[]
    movesBranches: boolean
    onMovesBranchesChange(movesBranches: boolean): void
    // Which branches and tags keep what is rewritten, or null when none do.
    keptText: string | null
    // Shown after the pushed warning.
    children?: ReactNode
}

/** What else a rewrite of commits touches, and whether other branches move with it. */
export function RewriteNotices({
    pushedWarning,
    movableBranches,
    movesBranches,
    onMovesBranchesChange,
    keptText,
    children
}: RewriteNoticesProps): React.JSX.Element {
    const unlisted = unlistedBranchesText(movableBranches)
    const checkbox = (
        <label className="flex flex-none items-start gap-2 text-ink-2">
            <input
                className="mt-0.75 flex-none"
                type="checkbox"
                checked={movesBranches}
                onChange={(event) => onMovesBranchesChange(event.target.checked)}
            />
            <span className="min-w-0 wrap-anywhere">{moveBranchesText(movableBranches)}</span>
        </label>
    )

    return (
        <>
            {pushedWarning !== null && <div className="banner banner-warning flex-none">{pushedWarning}</div>}
            {children}
            {movableBranches.length > 0 &&
                (unlisted === null ? checkbox : <TextTooltip text={unlisted}>{checkbox}</TextTooltip>)}
            {keptText !== null && <p className="flex-none text-small wrap-anywhere text-ink-2">{keptText}</p>}
        </>
    )
}
