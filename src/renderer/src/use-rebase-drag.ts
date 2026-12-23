import type { DragEndEvent, DragMoveEvent, DragStartEvent } from '@dnd-kit/react'
import { useRef, useState, type RefObject } from 'react'

export interface RebaseDragRows {
    // In the order shown.
    rows: readonly { commitHash: string; isMerge: boolean }[]
    picked: ReadonlySet<string>
    rowHeight: number
    // Set to true from the start of a drag to its end.
    isDraggingRef: RefObject<boolean>
    // The element that holds the rows, whose top is where the first row starts.
    rowsRef: RefObject<HTMLElement | null>
    // `gap` is the row in the shown order that the moved rows land before.
    onDrop(commitHashes: string[], gap: number): void
}

export interface RebaseDrag {
    // The row whose handle is being dragged, and every row that moves with it.
    sourceHash: string | null
    movingHashes: ReadonlySet<string>
    // The place the rows would land, as `onDrop` takes it.
    gap: number | null
    onDragStart(event: DragStartEvent): void
    onDragMove(event: DragMoveEvent): void
    onDragEnd(event: DragEndEvent): void
    // Finds the place again after the list scrolls under a still pointer.
    onScroll(): void
}

const NOTHING_MOVING: ReadonlySet<string> = new Set()

/** Dragging rows of the rebase list by their handles. Rows stay still until they are dropped. */
export function useRebaseDrag({
    rows,
    picked,
    rowHeight,
    isDraggingRef,
    rowsRef,
    onDrop
}: RebaseDragRows): RebaseDrag {
    const [moving, setMoving] = useState<{ sourceHash: string; hashes: ReadonlySet<string> } | null>(null)
    const [gap, setGap] = useState<number | null>(null)
    const pointerY = useRef<number | null>(null)

    // The first row of the stretch between merges that holds `commitHash`, and the row just past it.
    function stretchOf(commitHash: string): { first: number; end: number } {
        const index = rows.findIndex((row) => row.commitHash === commitHash)
        let first = index
        while (first > 0 && !rows[first - 1].isMerge) first--
        let end = index + 1
        while (end < rows.length && !rows[end].isMerge) end++
        return { first, end }
    }

    function placeAt(y: number, sourceHash: string): number {
        const top = rowsRef.current!.getBoundingClientRect().top
        const { first, end } = stretchOf(sourceHash)
        return Math.min(end, Math.max(first, Math.round((y - top) / rowHeight)))
    }

    function stop(): void {
        isDraggingRef.current = false
        pointerY.current = null
        setMoving(null)
        setGap(null)
    }

    return {
        sourceHash: moving?.sourceHash ?? null,
        movingHashes: moving?.hashes ?? NOTHING_MOVING,
        gap,
        onDragStart: (event) => {
            const sourceHash = String(event.operation.source!.id)
            const { first, end } = stretchOf(sourceHash)
            // Picked rows beyond a merge stay where they are.
            const hashes = picked.has(sourceHash)
                ? rows
                      .slice(first, end)
                      .flatMap(({ commitHash }) => (picked.has(commitHash) ? [commitHash] : []))
                : [sourceHash]
            isDraggingRef.current = true
            setMoving({ sourceHash, hashes: new Set(hashes) })
        },
        onDragMove: (event) => {
            const sourceHash = event.operation.source?.id
            if (sourceHash === undefined) return
            pointerY.current = event.to?.y ?? event.operation.position.current.y
            setGap(placeAt(pointerY.current, String(sourceHash)))
        },
        onDragEnd: (event) => {
            if (!event.canceled && gap !== null && moving !== null) onDrop([...moving.hashes], gap)
            stop()
        },
        onScroll: () => {
            if (pointerY.current !== null && moving !== null) {
                setGap(placeAt(pointerY.current, moving.sourceHash))
            }
        }
    }
}
