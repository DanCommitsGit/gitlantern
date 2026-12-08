import type { DiffHunk } from '../../shared/repository-types'

/**
 * What is picked in a diff: a whole hunk, or the changed lines of one hunk from where the pick started (anchor) to where
 * it ends now (focus). `anchor` and `focus` are indexes into the hunk's lines.
 */
export interface HunkPick {
    hunkIndex: number
    lines: { anchor: number; focus: number } | null
}

export type PickStep = 1 | -1

function isChange(hunk: DiffHunk, lineIndex: number): boolean {
    const kind = hunk.lines[lineIndex]?.kind
    return kind === 'added' || kind === 'removed'
}

export function changedLineIndexes(hunk: DiffHunk): number[] {
    return hunk.lines.flatMap((_line, index) => (isChange(hunk, index) ? [index] : []))
}

/** The changed lines a pick covers, or null when it is a whole hunk. */
export function pickedLineIndexes(hunks: DiffHunk[], pick: HunkPick): number[] | null {
    if (pick.lines === null) return null
    const first = Math.min(pick.lines.anchor, pick.lines.focus)
    const last = Math.max(pick.lines.anchor, pick.lines.focus)
    return changedLineIndexes(hunks[pick.hunkIndex]).filter((index) => index >= first && index <= last)
}

export function isLinePicked(
    hunks: DiffHunk[],
    pick: HunkPick | null,
    hunkIndex: number,
    lineIndex: number
): boolean {
    if (pick === null || pick.hunkIndex !== hunkIndex || !isChange(hunks[hunkIndex], lineIndex)) return false
    return pickedLineIndexes(hunks, pick)?.includes(lineIndex) ?? true
}

/**
 * Picks a changed line. With `extend`, a line pick in the same hunk grows or shrinks to end at this line instead.
 * A line that isn't a change leaves the pick as it was.
 */
export function pickLine(
    hunks: DiffHunk[],
    pick: HunkPick | null,
    hunkIndex: number,
    lineIndex: number,
    extend: boolean
): HunkPick | null {
    if (!isChange(hunks[hunkIndex], lineIndex)) return pick
    if (extend && pick !== null && pick.hunkIndex === hunkIndex && pick.lines !== null) {
        return { hunkIndex, lines: { anchor: pick.lines.anchor, focus: lineIndex } }
    }
    return { hunkIndex, lines: { anchor: lineIndex, focus: lineIndex } }
}

/** Picks the whole next or previous hunk, starting from the first or last when nothing is picked. */
export function pickNextHunk(hunks: DiffHunk[], pick: HunkPick | null, step: PickStep): HunkPick | null {
    if (hunks.length === 0) return null
    const hunkIndex =
        pick === null
            ? step === 1
                ? 0
                : hunks.length - 1
            : Math.min(hunks.length - 1, Math.max(0, pick.hunkIndex + step))
    return { hunkIndex, lines: null }
}

/**
 * Moves the end of a line pick to the next or previous changed line in its hunk. A whole hunk becomes its first changed
 * line going down or its last going up. With nothing picked, the first or last hunk is used.
 */
export function extendPick(hunks: DiffHunk[], pick: HunkPick | null, step: PickStep): HunkPick | null {
    const hunkIndex = pick?.hunkIndex ?? (step === 1 ? 0 : hunks.length - 1)
    const changed = hunks[hunkIndex] === undefined ? [] : changedLineIndexes(hunks[hunkIndex])
    if (changed.length === 0) return pick

    if (pick === null || pick.lines === null) {
        const lineIndex = step === 1 ? changed[0] : (changed.at(-1) as number)
        return { hunkIndex, lines: { anchor: lineIndex, focus: lineIndex } }
    }
    const { anchor, focus } = pick.lines
    const nextFocus =
        step === 1 ? changed.find((index) => index > focus) : changed.findLast((index) => index < focus)
    return nextFocus === undefined ? pick : { hunkIndex, lines: { anchor, focus: nextFocus } }
}
