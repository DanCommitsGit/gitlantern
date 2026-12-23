import { useEffect, useRef, useState } from 'react'
import type { RebaseListFrom } from '../../shared/rebase-list'

export interface OpenRebaseList {
    from: RebaseListFrom
    // Different for each opening, so opening again starts a new list.
    openingNumber: number
}

/** Which interactive rebase list is open, and the question asked before a changed one is closed. */
export interface RebaseListPlace {
    openList: OpenRebaseList | null
    isAskingToDiscard: boolean
    open(from: RebaseListFrom): void
    // Closes the list and then does `next`, asking first when the list was changed.
    leave(next?: () => void): void
    // Closes the list without asking, after it ran.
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
    const isEdited = useRef(false)
    const openingCount = useRef(0)
    const isRunning = useRef(false)
    const reportedChanged = useRef(false)

    // The main process asks before a window with a changed list closes. The question says no commits have changed, so it
    // isn't asked while the list runs.
    function reportChanged(): void {
        const isChanged = isEdited.current && !isRunning.current
        if (isChanged === reportedChanged.current) return
        reportedChanged.current = isChanged
        void window.api.setRebaseListChanged(isChanged)
    }

    useEffect(() => () => void window.api.setRebaseListChanged(false), [])

    function close(): void {
        isEdited.current = false
        reportChanged()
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
        isAskingToDiscard: waiting !== null,
        open: (from) => leave(() => setOpenList({ from, openingNumber: ++openingCount.current })),
        leave,
        close,
        discard: () => {
            close()
            waiting?.next()
        },
        keepEditing: () => setWaiting(null),
        setEdited: (edited) => {
            isEdited.current = edited
            reportChanged()
        },
        setRunning: (running) => {
            isRunning.current = running
            reportChanged()
        }
    }
}
