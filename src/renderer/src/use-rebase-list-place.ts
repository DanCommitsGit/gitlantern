import { useEffect, useRef, useState } from 'react'
import type { ChangedList, RebaseListFrom } from '../../shared/rebase-list'

// The view a list of remaining commits was opened from, which Save and Cancel go back to.
export type OpeningView = 'changes' | 'history'

export type OpenRebaseList = (
    { kind: 'rebase'; from: RebaseListFrom } | { kind: 'remaining'; returnView: OpeningView }
) & {
    // Different for each opening, so opening again starts a new list.
    openingNumber: number
}

/** Which list of commits to rebase is open, and the question asked before a changed one is closed. */
export interface RebaseListPlace {
    openList: OpenRebaseList | null
    // Whether the open list has changes.
    isEdited: boolean
    isAskingToDiscard: boolean
    open(from: RebaseListFrom): void
    openRemaining(returnView: OpeningView): void
    // Closes the list and then does `next`, asking first when the list was changed.
    leave(next?: () => void): void
    // Closes the list without asking, after it ran or was saved.
    close(): void
    discard(): void
    keepEditing(): void
    setEdited(isEdited: boolean): void
    // While the list runs, `open` and `leave` do nothing.
    setRunning(isRunning: boolean): void
}

export function useRebaseListPlace(): RebaseListPlace {
    const [openList, setOpenList] = useState<OpenRebaseList | null>(null)
    // What to do once the changes are discarded; null when nothing is being asked.
    const [waiting, setWaiting] = useState<{ next(): void } | null>(null)
    const [isEditedShown, setIsEditedShown] = useState(false)
    const isEdited = useRef(false)
    const openingCount = useRef(0)
    const isRunning = useRef(false)
    const reportedChanged = useRef<ChangedList | null>(null)

    // The main process asks before a window with a changed list closes. The question says no commits have changed, so it
    // isn't asked while the list runs.
    function reportChanged(): void {
        const changedList = isEdited.current && !isRunning.current ? (openList?.kind ?? null) : null
        if (changedList === reportedChanged.current) return
        reportedChanged.current = changedList
        void window.api.setRebaseListChanged(changedList)
    }

    useEffect(() => () => void window.api.setRebaseListChanged(null), [])

    function setEdited(edited: boolean): void {
        isEdited.current = edited
        setIsEditedShown(edited)
        reportChanged()
    }

    function close(): void {
        setEdited(false)
        setOpenList(null)
        setWaiting(null)
    }

    function leave(next: () => void = () => {}): void {
        if (isRunning.current) return
        if (openList !== null && isEdited.current) {
            setWaiting({ next })
            return
        }
        close()
        next()
    }

    return {
        openList,
        isEdited: isEditedShown,
        isAskingToDiscard: waiting !== null,
        open: (from) =>
            leave(() => setOpenList({ kind: 'rebase', from, openingNumber: ++openingCount.current })),
        openRemaining: (returnView) =>
            leave(() =>
                setOpenList({ kind: 'remaining', returnView, openingNumber: ++openingCount.current })
            ),
        leave,
        close,
        discard: () => {
            close()
            waiting?.next()
        },
        keepEditing: () => setWaiting(null),
        setEdited,
        setRunning: (running) => {
            isRunning.current = running
            reportChanged()
        }
    }
}
