import { useLayoutEffect, useRef, useState } from 'react'
import type { RebaseAction, RebaseLine } from '../../../shared/rebase-list'
import type { BranchMenu } from '../branch-menu-items'
import { listProblem } from '../rebase-list-request'
import { moveLinesToGap, stepLines } from '../rebase-list-moves'
import { movedText, problemText } from '../rebase-list-text'
import { useSettings } from '../settings/settings-context'
import { useEscapeKey } from '../use-escape-key'
import { useRebaseList, type RebaseListOptions } from '../use-rebase-list'
import { RebaseDetails } from './RebaseDetails'
import { RebaseListBar } from './RebaseListBar'
import { RebaseListNotices } from './RebaseListNotices'
import { RebaseRowList, type RowFocus } from './RebaseRowList'
import { ResizableSplit } from './ResizableSplit'

export interface RebaseListViewProps extends RebaseListOptions {
    isShown: boolean
    branchMenu: BranchMenu
    // Closes the list, asking first when it was changed.
    onClose(): void
}

/** The interactive rebase list, which takes the log's place in History. */
export function RebaseListView({
    isShown,
    branchMenu,
    onClose,
    ...listOptions
}: RebaseListViewProps): React.JSX.Element {
    const list = useRebaseList(listOptions)
    const { state, isRunning, dispatch } = list
    const { commitDetailPlace, rebaseListOrder } = useSettings().settings
    const isNewestFirst = rebaseListOrder === 'newest-first'
    const [rowFocus, setRowFocus] = useState<RowFocus | null>(null)
    const [announcement, setAnnouncement] = useState('')
    const isDraggingRef = useRef(false)

    const summaryRef = useRef<HTMLTextAreaElement>(null)
    const wantsSummary = useRef(false)
    const [summaryRequest, setSummaryRequest] = useState(0)
    useLayoutEffect(() => {
        if (summaryRequest > 0) summaryRef.current?.focus()
    }, [summaryRequest])
    // A closing menu gives focus back to its button unless Reword was just chosen in it.
    const menuFinalFocus = (): HTMLElement | boolean => {
        const summary = wantsSummary.current ? summaryRef.current : null
        wantsSummary.current = false
        return summary ?? true
    }

    // Focuses the selected row when the list opens, so the keys work right away.
    const isRead = state !== null
    const [wasRead, setWasRead] = useState(false)
    if (isRead && !wasRead) {
        setWasRead(true)
        setRowFocus({ commitHash: state.shownHash })
    }

    // During a drag, Escape cancels the drag.
    useEscapeKey(
        isShown && !isRunning
            ? () => {
                  if (isDraggingRef.current) return false
                  onClose()
                  return true
              }
            : null
    )

    function setAction(commitHashes: string[], action: RebaseAction, source: 'menu' | 'key'): void {
        dispatch({ type: 'set-action', commitHashes, action })
        if (action !== 'reword' || commitHashes.length !== 1) return
        wantsSummary.current = source === 'menu'
        dispatch({
            type: 'click',
            commitHash: commitHashes[0],
            modifiers: { toggle: false, range: false },
            shownOrder: commitHashes
        })
        setSummaryRequest((request) => request + 1)
    }

    // Says nothing for a move that left every row where it was.
    function announceMove(moved: RebaseLine[], commitHashes: string[], direction: 'up' | 'down'): void {
        if (moved.some((line, index) => line !== state!.lines[index])) {
            setAnnouncement(movedText(commitHashes, direction))
        }
    }

    const listProblemFound = state === null ? null : listProblem(state)
    const operation = listOptions.status.operation
    const blockedReason =
        operation !== null
            ? `Finish or abort the ${operation.kind} first`
            : listProblemFound && problemText(listProblemFound)

    const listPane = (
        <>
            <RebaseListBar
                branchName={state === null ? listOptions.status.branchName : state.list.branchName}
                typedCommand={list.typedCommand}
                blockedReason={blockedReason}
                isReady={isRead}
                isRunning={isRunning}
                onStart={list.start}
                onCancel={onClose}
            />
            <RebaseListNotices
                effects={list.effects}
                pushedTo={state?.list.pushedTo ?? null}
                preview={list.preview}
                movesBranches={list.movesBranches}
                onMovesBranchesChange={list.setMovesBranches}
                failure={list.failure}
            />
            {state !== null && (
                <RebaseRowList
                    state={state}
                    isNewestFirst={isNewestFirst}
                    isCompact={commitDetailPlace === 'right'}
                    isLocked={isRunning}
                    branchMenu={branchMenu}
                    focus={rowFocus}
                    isDraggingRef={isDraggingRef}
                    menuFinalFocus={menuFinalFocus}
                    onClick={(commitHash, modifiers, shownOrder) =>
                        dispatch({ type: 'click', commitHash, modifiers, shownOrder })
                    }
                    onFocusRow={(commitHash) => setRowFocus({ commitHash })}
                    onSetAction={setAction}
                    onStep={(direction, focusedHash) => {
                        const towardNewest = (direction === 'up') === isNewestFirst
                        const step = towardNewest ? 1 : -1
                        dispatch({ type: 'step', step })
                        setRowFocus({ commitHash: focusedHash })
                        const moved = stepLines(state.lines, state.picked.items, step)
                        announceMove(moved, [...state.picked.items], direction)
                    }}
                    onDrop={(commitHashes, shownGap) => {
                        const gap = isNewestFirst ? state.lines.length - shownGap : shownGap
                        dispatch({ type: 'move', commitHashes, gap })
                        const shownOrder = state.lines.map((line) => line.commitHash)
                        if (isNewestFirst) shownOrder.reverse()
                        const from = shownOrder.findIndex((hash) => commitHashes.includes(hash))
                        const moved = moveLinesToGap(state.lines, new Set(commitHashes), gap)
                        announceMove(moved, commitHashes, shownGap < from ? 'up' : 'down')
                    }}
                    onShowOlder={list.showOlder}
                />
            )}
            <p className="sr-only" aria-live="polite">
                {announcement}
            </p>
        </>
    )
    const details =
        state === null ? (
            <section className="pane flex-1" />
        ) : (
            <RebaseDetails
                state={state}
                place={commitDetailPlace}
                isLocked={isRunning}
                summaryRef={summaryRef}
                dispatch={dispatch}
            />
        )

    return commitDetailPlace === 'under' ? (
        <section className="pane flex-1">
            <ResizableSplit
                sizeSetting="logHeightPercent"
                separatorLabel="Resize rebase list"
                className="min-h-0 flex-1"
                first={<div className="flex min-h-0 min-w-0 flex-1 flex-col">{listPane}</div>}
                second={details}
            />
        </section>
    ) : (
        <ResizableSplit
            sizeSetting="listWidth"
            separatorLabel="Resize rebase list"
            className="min-w-0 flex-1"
            first={<section className="pane flex-1">{listPane}</section>}
            second={details}
        />
    )
}
