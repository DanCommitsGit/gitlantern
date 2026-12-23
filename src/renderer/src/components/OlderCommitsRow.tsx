import type { Ref } from 'react'
import { addedRows, type RebaseListState } from '../rebase-list-state'
import { addedText, removedText } from '../rebase-list-text'
import { currentBranchLabel } from '../branch-join-text'

interface OlderCommitsRowProps {
    state: RebaseListState
    isLocked: boolean
    ref: Ref<HTMLDivElement>
    onShowOlder(): void
    onLeaveOut(): void
    onAddBack(): void
}

/** The old end of the list: Show older commits, or leaving out the ones a picked place added and adding them back. */
export function OlderCommitsRow({
    state,
    isLocked,
    ref,
    onShowOlder,
    onLeaveOut,
    onAddBack
}: OlderCommitsRowProps): React.JSX.Element | null {
    const { list } = state
    const addedCount = addedRows(state).length
    const isLeftOff = list.leftOffCount > 0
    if (!list.hasOlder && !isLeftOff && addedCount === 0) return null

    let text: string | null = null
    let label = 'Show older commits'
    let onClick = onShowOlder
    if (isLeftOff) {
        text = removedText(list.leftOffCount, currentBranchLabel(list.branchName))
        label = list.leftOffCount === 1 ? 'Add it back' : 'Add them back'
        onClick = onAddBack
    } else if (addedCount > 0) {
        text = addedText(addedCount)
        label = addedCount === 1 ? 'Leave it out' : 'Leave them out'
        onClick = onLeaveOut
    }

    return (
        <div className="flex min-h-11 flex-wrap items-center gap-2 px-3 py-1" ref={ref}>
            {text !== null && (
                <span
                    className={`min-w-0 text-small wrap-anywhere ${isLeftOff ? 'banner banner-warning px-2 py-1' : 'text-ink-2'}`}
                >
                    {text}
                </span>
            )}
            <button className="button flex-none" type="button" disabled={isLocked} onClick={onClick}>
                {label}
            </button>
        </div>
    )
}
