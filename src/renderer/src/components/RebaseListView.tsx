import { placeName } from '../../../shared/rebase-list'
import type { Branch, Tag } from '../../../shared/repository-types'
import { currentBranchLabel } from '../branch-join-text'
import type { BranchMenu } from '../branch-menu-items'
import { GLOSSARY } from '../glossary'
import { listProblem } from '../rebase-list-request'
import { addedRows } from '../rebase-list-state'
import {
    addedText,
    alreadyThereText,
    problemText,
    REBASE_LIST_EXPLANATION,
    removedText
} from '../rebase-list-text'
import { useRebaseList, type RebaseListOptions } from '../use-rebase-list'
import { Hint } from './Hint'
import { KeepMergesCheckbox } from './KeepMergesCheckbox'
import { NothingToApply } from './NothingToApply'
import { OlderCommitsRow } from './OlderCommitsRow'
import { RebaseListBar } from './RebaseListBar'
import { RebaseListNotices } from './RebaseListNotices'
import { RebaseListPanes } from './RebaseListPanes'
import { RebaseOntoControl } from './RebaseOntoControl'

export interface RebaseListViewProps extends RebaseListOptions {
    isShown: boolean
    branchMenu: BranchMenu
    branches: Branch[]
    tags: Tag[]
    // Closes the list, asking first when it was changed.
    onClose(): void
}

/** The interactive rebase list, which takes the log's place in History. */
export function RebaseListView({
    isShown,
    branchMenu,
    branches,
    tags,
    onClose,
    ...listOptions
}: RebaseListViewProps): React.JSX.Element {
    const list = useRebaseList(listOptions)
    const { state, isRunning, dispatch } = list
    const isRead = state !== null

    let olderNote = ''
    if (state !== null && state.list.leftOffCount > 0) {
        olderNote = removedText(state.list.leftOffCount, currentBranchLabel(state.list.branchName))
    } else if (state !== null && addedRows(state).length > 0) {
        olderNote = addedText(addedRows(state).length)
    }

    const listProblemFound = state === null ? null : listProblem(state)
    const operation = listOptions.status.operation
    const blockedReason =
        operation !== null
            ? `Finish or abort the ${operation.kind} first`
            : listProblemFound && problemText(listProblemFound)
    const branchName = state === null ? listOptions.status.branchName : state.list.branchName
    const onto = state?.list.onto ?? null

    const header = (
        <>
            <RebaseListBar
                title={
                    <Hint entry={GLOSSARY.interactiveRebase}>
                        {branchName === null ? 'Interactive rebase' : `Interactive rebase of ${branchName}`}
                    </Hint>
                }
                typedCommand={list.typedCommand}
                explanation={REBASE_LIST_EXPLANATION}
                actionLabel="Start rebase"
                runningLabel="Rebasing…"
                blockedReason={blockedReason}
                isReady={isRead && !list.isReading}
                isRunning={isRunning}
                onAction={list.start}
                onCancel={onClose}
            >
                <RebaseOntoControl
                    state={state}
                    branches={branches}
                    tags={tags}
                    isDisabled={!isRead || isRunning}
                    onPick={list.onto.pickPlace}
                />
                {state !== null && onto !== null && state.list.rows.some((row) => row.isMerge) && (
                    <KeepMergesCheckbox
                        // The choice shows at once, while the list is still being read with it.
                        checked={
                            (list.isReading ? list.onto.chosenKeepsMerges : null) ?? state.list.keepsMerges
                        }
                        disabled={isRunning}
                        onChange={list.onto.setKeepsMerges}
                    />
                )}
            </RebaseListBar>
            <RebaseListNotices
                effects={list.effects}
                preview={list.preview}
                movesBranches={list.movesBranches}
                onMovesBranchesChange={list.setMovesBranches}
                failure={list.failure}
            />
        </>
    )

    return (
        <RebaseListPanes
            state={state}
            dispatch={dispatch}
            isRunning={isRunning}
            isShown={isShown}
            onClose={onClose}
            header={header}
            note={olderNote}
            branchMenu={branchMenu}
            emptyList={
                state !== null && onto !== null && state.list.rows.length === 0 ? (
                    <NothingToApply list={state.list} onto={onto} />
                ) : undefined
            }
            olderRow={(ref) =>
                state !== null && (
                    <OlderCommitsRow
                        state={state}
                        isLocked={isRunning}
                        ref={ref}
                        onShowOlder={list.showOlder}
                        onLeaveOut={list.onto.leaveOlderOut}
                        onAddBack={list.onto.addOlderBack}
                    />
                )
            }
            noteOf={(row) =>
                onto !== null && row.isAlreadyThere && row.leftOut === null
                    ? alreadyThereText(placeName(onto))
                    : null
            }
        />
    )
}
