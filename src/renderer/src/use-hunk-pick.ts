import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { DiffHunk } from '../../shared/repository-types'
import type { AlignedHunk } from './diff-alignment'
import {
    extendPick,
    pickLine,
    pickNextHunk,
    type HunkPick,
    type OldPartnerOf,
    type PickGesture,
    type PickStep
} from './hunk-picking'
import { oldPartners } from './line-partners'

export interface HunkPicking {
    pick: HunkPick | null
    /** Picks a line as `gesture` says. Unless it toggles the line, a drag over line numbers starts here. */
    startLinePick(hunkIndex: number, lineIndex: number, gesture: PickGesture): void
    /** Moves the end of a drag that started in the same hunk to this line. */
    dragOverLine(hunkIndex: number, lineIndex: number): void
    pickNextHunk(step: PickStep): void
    extendPick(step: PickStep): void
}

/** Keeps what is picked in a diff, until the diff's contents change. */
export function useHunkPick(hunks: DiffHunk[], alignedHunks: AlignedHunk[]): HunkPicking {
    const oldPartnerOf = useMemo<OldPartnerOf>(() => {
        const partners = alignedHunks.map(oldPartners)
        return (hunkIndex, lineIndex) => partners[hunkIndex].get(lineIndex)
    }, [alignedHunks])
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
            startLinePick: (hunkIndex, lineIndex, gesture) => {
                isDragging.current = gesture !== 'toggle'
                update((current) => pickLine(hunks, current, hunkIndex, lineIndex, gesture, oldPartnerOf))
            },
            dragOverLine: (hunkIndex, lineIndex) => {
                if (!isDragging.current) return
                update((current) =>
                    current?.hunkIndex === hunkIndex && current.lines !== null
                        ? pickLine(hunks, current, hunkIndex, lineIndex, 'extend', oldPartnerOf)
                        : current
                )
            },
            pickNextHunk: (step) => update((current) => pickNextHunk(hunks, current, step)),
            extendPick: (step) => update((current) => extendPick(hunks, current, step, oldPartnerOf))
        }),
        [pick, hunks, oldPartnerOf, update]
    )
}
