import type { DiffHunk } from '../../shared/repository-types'

/**
 * What is picked in a diff: a whole hunk, or some changed lines of one hunk. `lines` holds indexes into the
 * hunk's lines. A range starts at `anchor` and ends at `focus`.
 */
export interface HunkPick {
    hunkIndex: number
    lines: { picked: number[]; anchor: number; focus: number } | null
}

export type PickStep = 1 | -1

/** Start a new pick, extend a range to the line, or pick or unpick the line. */
export type PickGesture = 'replace' | 'extend' | 'toggle'

/** The old line that a new line replaces, or undefined. */
export type OldPartnerOf = (hunkIndex: number, lineIndex: number) => number | undefined

function isChange(hunk: DiffHunk, lineIndex: number): boolean {
    const kind = hunk.lines[lineIndex]?.kind
    return kind === 'added' || kind === 'removed'
}

export function changedLineIndexes(hunk: DiffHunk): number[] {
    return hunk.lines.flatMap((_line, index) => (isChange(hunk, index) ? [index] : []))
}

/** The changed lines a pick covers, or null when it is a whole hunk. */
export function pickedLineIndexes(pick: HunkPick): number[] | null {
    return pick.lines?.picked ?? null
}

// The changed lines from anchor to focus, with the old line that each new one among them replaces.
function rangePick(
    hunks: DiffHunk[],
    hunkIndex: number,
    anchor: number,
    focus: number,
    oldPartnerOf: OldPartnerOf
): HunkPick {
    const first = Math.min(anchor, focus)
    const last = Math.max(anchor, focus)
    const inRange = changedLineIndexes(hunks[hunkIndex]).filter((index) => index >= first && index <= last)
    const partners = inRange.flatMap((index) => oldPartnerOf(hunkIndex, index) ?? [])
    const picked = [...new Set([...inRange, ...partners])].sort((left, right) => left - right)
    return { hunkIndex, lines: { picked, anchor, focus } }
}

export function isLinePicked(
    hunks: DiffHunk[],
    pick: HunkPick | null,
    hunkIndex: number,
    lineIndex: number
): boolean {
    if (pick === null || pick.hunkIndex !== hunkIndex || !isChange(hunks[hunkIndex], lineIndex)) return false
    return pick.lines?.picked.includes(lineIndex) ?? true
}

// Picks or unpicks a line, along with the old line it replaces. An emptied pick becomes null.
function toggleLine(
    hunks: DiffHunk[],
    pick: HunkPick | null,
    hunkIndex: number,
    lineIndex: number,
    oldPartnerOf: OldPartnerOf
): HunkPick | null {
    const current =
        pick?.hunkIndex === hunkIndex ? (pick.lines?.picked ?? changedLineIndexes(hunks[hunkIndex])) : []
    const partner = oldPartnerOf(hunkIndex, lineIndex)
    const toggled = partner === undefined ? [lineIndex] : [partner, lineIndex]
    const picked = current.includes(lineIndex)
        ? current.filter((index) => !toggled.includes(index))
        : [...new Set([...current, ...toggled])].sort((left, right) => left - right)
    if (picked.length === 0) return null
    return { hunkIndex, lines: { picked, anchor: lineIndex, focus: lineIndex } }
}

/**
 * Picks a changed line. `extend` grows or shrinks a line pick in the same hunk to end at this line. `toggle` picks or
 * unpicks this line and the old line it replaces. Another hunk's pick is dropped. A line that isn't a change leaves the pick as it was.
 */
export function pickLine(
    hunks: DiffHunk[],
    pick: HunkPick | null,
    hunkIndex: number,
    lineIndex: number,
    gesture: PickGesture,
    oldPartnerOf: OldPartnerOf
): HunkPick | null {
    if (!isChange(hunks[hunkIndex], lineIndex)) return pick
    if (gesture === 'toggle') return toggleLine(hunks, pick, hunkIndex, lineIndex, oldPartnerOf)
    const current = pick?.hunkIndex === hunkIndex ? pick.lines : null
    const anchor = gesture === 'extend' && current !== null ? current.anchor : lineIndex
    return rangePick(hunks, hunkIndex, anchor, lineIndex, oldPartnerOf)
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
export function extendPick(
    hunks: DiffHunk[],
    pick: HunkPick | null,
    step: PickStep,
    oldPartnerOf: OldPartnerOf
): HunkPick | null {
    const hunkIndex = pick?.hunkIndex ?? (step === 1 ? 0 : hunks.length - 1)
    const changed = hunks[hunkIndex] === undefined ? [] : changedLineIndexes(hunks[hunkIndex])
    if (changed.length === 0) return pick

    if (pick === null || pick.lines === null) {
        const lineIndex = step === 1 ? changed[0] : (changed.at(-1) as number)
        return rangePick(hunks, hunkIndex, lineIndex, lineIndex, oldPartnerOf)
    }
    const { anchor, focus } = pick.lines
    const nextFocus =
        step === 1 ? changed.find((index) => index > focus) : changed.findLast((index) => index < focus)
    return nextFocus === undefined ? pick : rangePick(hunks, hunkIndex, anchor, nextFocus, oldPartnerOf)
}
