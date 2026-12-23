import type { RebasePreview } from '../../../shared/rebase-list'
import { shortHashOf } from '../../../shared/short-hash'
import type { RebaseEffects } from '../rebase-list-request'
import { pushedText } from '../rebase-list-text'
import { keptByText } from '../rewrite-text'
import { ConflictWarning } from './ConflictWarning'
import { RewriteNotices } from './RewriteNotices'

interface RebaseListNoticesProps {
    // null until the list has been read.
    effects: RebaseEffects | null
    pushedTo: string | null
    preview: RebasePreview | null
    movesBranches: boolean
    onMovesBranchesChange(movesBranches: boolean): void
    failure: string | null
}

/** What running the list would touch and run into, and why it failed. */
export function RebaseListNotices({
    effects,
    pushedTo,
    preview,
    movesBranches,
    onMovesBranchesChange,
    failure
}: RebaseListNoticesProps): React.JSX.Element | null {
    const pushedWarning =
        effects?.isPushedChanged && pushedTo !== null
            ? pushedText(effects.oldestChangedHash!, pushedTo)
            : null
    const movableBranches = effects?.movableBranches ?? []
    const keptText =
        effects === null || effects.keptBy.length === 0
            ? null
            : keptByText(effects.keptBy, effects.changedCount === 1 ? 'commit' : 'commits')
    const conflict = preview?.conflict ?? null
    const willStash = preview?.willStash ?? false
    const hasNotice =
        pushedWarning !== null || movableBranches.length > 0 || keptText !== null || conflict !== null
    if (!hasNotice && !willStash && failure === null) return null

    return (
        <div className="flex max-h-1/2 flex-none flex-col gap-2 overflow-auto border-b border-line p-3">
            <RewriteNotices
                pushedWarning={pushedWarning}
                movableBranches={movableBranches}
                movesBranches={movesBranches}
                onMovesBranchesChange={onMovesBranchesChange}
                keptText={keptText}
            >
                {conflict !== null && (
                    <ConflictWarning
                        heading={`Expected conflicts in ${shortHashOf(conflict.commitHash)}${
                            conflict.paths.length > 0 ? ':' : ''
                        }`}
                        paths={conflict.paths}
                    />
                )}
                {willStash && (
                    <p className="flex-none text-ink-2">
                        Your uncommitted changes will be stashed, then put back.
                    </p>
                )}
            </RewriteNotices>
            {failure !== null && (
                <div className="banner banner-danger max-h-32 flex-none overflow-auto" role="alert">
                    {failure}
                </div>
            )}
        </div>
    )
}
