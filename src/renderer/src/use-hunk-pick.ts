import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DiffHunk } from '../../shared/repository-types'
import { extendPick, pickLine, pickNextHunk, type HunkPick, type PickStep } from './hunk-picking'

export interface HunkPicking {
    pick: HunkPick | null
    /** Starts a drag over line numbers at this line, or with `extend` moves the end of the pick to it. */
    startLinePick(hunkIndex: number, lineIndex: number, extend: boolean): void
    /** Moves the end of a drag that started in the same hunk to this line. */
    dragOverLine(hunkIndex: number, lineIndex: number): void
    pickNextHunk(step: PickStep): void
    extendPick(step: PickStep): void
}

/** Keeps what is picked in a diff, until the diff's contents change. */
export function useHunkPick(hunks: DiffHunk[]): HunkPicking {
    // Compared as text because a refresh reads the diff again into new objects.
    const contents = useMemo(() => JSON.stringify(hunks), [hunks])
    const [picked, setPicked] = useState<{ contents: string; pick: HunkPick | null }>({
        contents,
        pick: null
    })
    const pick = picked.contents === contents ? picked.pick : null
    const isDragging = useRef(false)

    useEffect(() => {
        const stopDragging = (): void => {
            isDragging.current = false
        }
        window.addEventListener('mouseup', stopDragging)
        return () => window.removeEventListener('mouseup', stopDragging)
    }, [])

    const update = useCallback(
        (change: (current: HunkPick | null) => HunkPick | null) =>
            setPicked((current) => ({
                contents,
                pick: change(current.contents === contents ? current.pick : null)
            })),
        [contents]
    )

    return useMemo(
        () => ({
            pick,
            startLinePick: (hunkIndex, lineIndex, extend) => {
                isDragging.current = true
                update((current) => pickLine(hunks, current, hunkIndex, lineIndex, extend))
            },
            dragOverLine: (hunkIndex, lineIndex) => {
                if (!isDragging.current) return
                update((current) =>
                    current?.hunkIndex === hunkIndex && current.lines !== null
                        ? pickLine(hunks, current, hunkIndex, lineIndex, true)
                        : current
                )
            },
            pickNextHunk: (step) => update((current) => pickNextHunk(hunks, current, step)),
            extendPick: (step) => update((current) => extendPick(hunks, current, step))
        }),
        [pick, hunks, update]
    )
}
