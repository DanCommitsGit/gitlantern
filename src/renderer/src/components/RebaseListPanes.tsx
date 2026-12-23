import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import type { RebaseAction } from '../../../shared/rebase-list'
import type { ListEditAction, ListEditState } from '../list-edit-state'
import { isAddedCommand, type ListCommandAction } from '../rebase-list-commands'
import type { ListLine } from '../rebase-list-lines'
import { moveLinesToGap, stepLines } from '../rebase-list-moves'
import { commandMovedText, movedText } from '../rebase-list-text'
import { useSettings } from '../settings/settings-context'
import { useEscapeKey } from '../use-escape-key'
import { RebaseDetails } from './RebaseDetails'
import { RebaseRowList, type RebaseRowListProps, type RowFocus } from './RebaseRowList'
import { ResizableSplit } from './ResizableSplit'

interface RebaseListPanesProps extends Pick<
    RebaseRowListProps,
    'olderRow' | 'noteOf' | 'branchMenu' | 'onRunAfter'
> {
    // null until the list has been read.
    state: ListEditState | null
    // The rows shown, oldest first, when they are more than the list's lines.
    rows?: readonly ListLine[]
    dispatch(action: ListEditAction | ListCommandAction): void
    // While git runs, the rows can't be changed.
    isRunning: boolean
    isShown: boolean
    // Closes the list, asking first when it was changed.
    onClose(): void
    // Above the rows.
    header: ReactNode
    // Shows in place of the rows when set.
    emptyList?: ReactNode
    // A screen reader says this each time it changes.
    note?: string
}

/** A list of commits to rebase beside the details of the selected one. */
export function RebaseListPanes({
    state,
    rows: shownRows,
    dispatch,
    isRunning,
    isShown,
    onClose,
    header,
    emptyList,
    note = '',
    ...rowListProps
}: RebaseListPanesProps): React.JSX.Element {
    const { commitDetailPlace, rebaseListOrder } = useSettings().settings
    const isNewestFirst = rebaseListOrder === 'newest-first'
    const rows = shownRows ?? state?.lines ?? []
    const commandRow = rows.find((row) => row.kind === 'command' && row.commitHash === state?.shownHash)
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
        if (state.shownHash !== null) setRowFocus({ commitHash: state.shownHash })
    }

    const [announcedNote, setAnnouncedNote] = useState('')
    if (note !== announcedNote) {
        setAnnouncedNote(note)
        setAnnouncement(note)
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
    function announceMove(moved: ListLine[], commitHashes: string[], direction: 'up' | 'down'): void {
        if (moved.some((line, index) => line !== state!.lines[index])) {
            setAnnouncement(movedText(commitHashes, direction))
        }
    }

    const listPane = (
        <>
            {header}
            {emptyList ??
                (state !== null && (
                    <RebaseRowList
                        {...rowListProps}
                        state={state}
                        rows={rows}
                        isNewestFirst={isNewestFirst}
                        isCompact={commitDetailPlace === 'right'}
                        isLocked={isRunning}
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
                            const focused = rows.find((row) => row.commitHash === focusedHash)
                            if (focused?.kind === 'command') {
                                if (focused.added === undefined) return
                                dispatch({ type: 'step-command', id: focusedHash, step })
                                setRowFocus({ commitHash: focusedHash })
                                setAnnouncement(commandMovedText(direction))
                                return
                            }
                            dispatch({ type: 'step', step })
                            setRowFocus({ commitHash: focusedHash })
                            const moved = stepLines(state.lines, state.picked.items, step)
                            announceMove(moved, [...state.picked.items], direction)
                        }}
                        onRemoveCommand={(id) => dispatch({ type: 'remove-command', id })}
                        onDrop={(commitHashes, shownGap) => {
                            const rowGap = isNewestFirst ? rows.length - shownGap : shownGap
                            const dragged = rows.find((row) => row.commitHash === commitHashes[0])
                            if (dragged !== undefined && isAddedCommand(dragged)) {
                                dispatch({ type: 'move-command', id: dragged.commitHash, gap: rowGap })
                                return
                            }
                            // The commands added to the list aren't among its lines.
                            const gap = rows.slice(0, rowGap).filter((row) => !isAddedCommand(row)).length
                            dispatch({ type: 'move', commitHashes, gap })
                            const shownOrder = state.lines.map((line) => line.commitHash)
                            if (isNewestFirst) shownOrder.reverse()
                            const from = shownOrder.findIndex((hash) => commitHashes.includes(hash))
                            const moved = moveLinesToGap(state.lines, new Set(commitHashes), gap)
                            announceMove(moved, commitHashes, shownGap < from ? 'up' : 'down')
                        }}
                    />
                ))}
            <p className="sr-only" aria-live="polite">
                {announcement}
            </p>
        </>
    )
    const details =
        state === null || state.shownHash === null ? (
            <section className="pane flex-1" />
        ) : (
            <RebaseDetails
                state={state}
                place={commitDetailPlace}
                commandRow={
                    commandRow?.kind === 'command' && commandRow.command !== undefined
                        ? { id: commandRow.commitHash, command: commandRow.command }
                        : null
                }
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
