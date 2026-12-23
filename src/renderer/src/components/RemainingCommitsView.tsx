import type { BranchMenu } from '../branch-menu-items'
import { problemText } from '../rebase-list-text'
import { EDIT_LIST_COMMAND, remainingTitle, SAVE_REMAINING_EXPLANATION } from '../remaining-commits-text'
import { useRemainingCommits, type RemainingCommitsOptions } from '../use-remaining-commits'
import { RebaseListBar } from './RebaseListBar'
import { RebaseListNotices } from './RebaseListNotices'
import { RebaseListPanes } from './RebaseListPanes'

export interface RemainingCommitsViewProps extends RemainingCommitsOptions {
    isShown: boolean
    branchMenu: BranchMenu
    // Closes the list, asking first when it was changed.
    onClose(): void
}

/** The commits a stopped rebase hasn't reached, in the log's place in History. */
export function RemainingCommitsView({
    isShown,
    branchMenu,
    onClose,
    ...options
}: RemainingCommitsViewProps): React.JSX.Element {
    const { remaining, dispatch, problem, failure, isRunning, save } = useRemainingCommits(options)

    const header = (
        <>
            <RebaseListBar
                title={remainingTitle(remaining?.read.branchName ?? null)}
                typedCommand={EDIT_LIST_COMMAND}
                explanation={SAVE_REMAINING_EXPLANATION}
                actionLabel="Save"
                runningLabel="Saving…"
                blockedReason={problem && problemText(problem)}
                isReady={remaining !== null}
                isRunning={isRunning}
                onAction={save}
                onCancel={onClose}
            />
            <RebaseListNotices
                effects={null}
                preview={null}
                movesBranches={false}
                onMovesBranchesChange={() => {}}
                failure={failure}
            />
        </>
    )

    return (
        <RebaseListPanes
            state={remaining?.list ?? null}
            dispatch={dispatch}
            isRunning={isRunning}
            isShown={isShown}
            onClose={onClose}
            header={header}
            branchMenu={branchMenu}
        />
    )
}
