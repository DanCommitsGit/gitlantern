import type { DiffHunk, DiffLine } from '../../shared/repository-types'

/** How many lines one step of an expander shows. */
export const CONTEXT_STEP = 20

/** Lines of the new version of a file, first to last, counted from 1. */
export interface LineRange {
    first: number
    last: number
}

export interface FileText {
    lines: string[]
    endsWithLineBreak: boolean
}

/** Hidden unchanged lines before, between or after hunks. */
export interface ContextGap {
    range: LineRange
    // The range the expander's "down" step shows, continuing the lines above; null when there is no such step.
    downStep: LineRange | null
    // The range the expander's "up" step shows, continuing the lines below; null when there is no such step.
    upStep: LineRange | null
}

export type DiffPiece =
    | { kind: 'hunk'; hunkIndex: number }
    | { kind: 'context'; lines: DiffLine[] }
    | { kind: 'gap'; gap: ContextGap }

export function toFileText(text: string): FileText {
    const endsWithLineBreak = text.endsWith('\n')
    const lines = text.split('\n').map((line) => line.replace(/\r$/, ''))
    if (endsWithLineBreak || text === '') lines.pop()
    return { lines, endsWithLineBreak }
}

interface HunkSide {
    // The first line of the hunk on this side, or the line after the hunk's position when it has none.
    first: number
    // The first line after the hunk.
    next: number
}

function hunkSide(start: string, count: string | undefined): HunkSide {
    const lineCount = count === undefined ? 1 : Number(count)
    // A side with no lines names the line before the hunk's position.
    const first = lineCount === 0 ? Number(start) + 1 : Number(start)
    return { first, next: first + lineCount }
}

export function hunkSides(header: string): { old: HunkSide; new: HunkSide } {
    const match = /^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/.exec(header)
    if (match === null) throw new Error(`Not a hunk header: ${header}`)
    return { old: hunkSide(match[1], match[2]), new: hunkSide(match[3], match[4]) }
}

function gapOf(range: LineRange, newLineCount: number): ContextGap {
    const size = range.last - range.first + 1
    if (size <= CONTEXT_STEP) return { range, downStep: null, upStep: null }
    return {
        range,
        downStep: range.first === 1 ? null : { first: range.first, last: range.first + CONTEXT_STEP - 1 },
        upStep:
            range.last === newLineCount ? null : { first: range.last - CONTEXT_STEP + 1, last: range.last }
    }
}

// The unchanged lines from `first` to `last`, shown or hidden as `revealed` says.
function regionPieces(
    first: number,
    last: number,
    oldOffset: number,
    newLineCount: number,
    file: FileText | null,
    revealed: LineRange[]
): DiffPiece[] {
    const pieces: DiffPiece[] = []
    const isShown = (line: number): boolean =>
        file !== null && revealed.some((range) => range.first <= line && line <= range.last)
    let line = first
    while (line <= last) {
        const shown = isShown(line)
        let runLast = line
        while (runLast < last && isShown(runLast + 1) === shown) runLast++
        if (shown && file !== null) {
            const lines: DiffLine[] = []
            for (let number = line; number <= runLast; number++) {
                lines.push({
                    kind: 'context',
                    oldLineNumber: number + oldOffset,
                    newLineNumber: number,
                    text: file.lines[number - 1] ?? ''
                })
            }
            pieces.push({ kind: 'context', lines })
        } else {
            pieces.push({ kind: 'gap', gap: gapOf({ first: line, last: runLast }, newLineCount) })
        }
        line = runLast + 1
    }
    return pieces
}

/**
 * The hunks in order with the unchanged lines around them: shown where `revealed` covers them and `file` is read,
 * and as gaps otherwise. `newLineCount` is null when the file's length isn't known, which leaves out every gap.
 */
export function diffPieces(
    hunks: DiffHunk[],
    newLineCount: number | null,
    file: FileText | null,
    revealed: LineRange[]
): DiffPiece[] {
    if (newLineCount === null || hunks.length === 0) {
        return hunks.map((_hunk, hunkIndex) => ({ kind: 'hunk', hunkIndex }))
    }

    const pieces: DiffPiece[] = []
    let nextOld = 1
    let nextNew = 1
    hunks.forEach((hunk, hunkIndex) => {
        const sides = hunkSides(hunk.header)
        pieces.push(
            ...regionPieces(nextNew, sides.new.first - 1, nextOld - nextNew, newLineCount, file, revealed),
            { kind: 'hunk', hunkIndex }
        )
        nextOld = sides.old.next
        nextNew = sides.new.next
    })
    pieces.push(...regionPieces(nextNew, newLineCount, nextOld - nextNew, newLineCount, file, revealed))

    // The empty line an editor shows after the last line break, once the end of the file is shown.
    const last = pieces.at(-1)
    if (last?.kind === 'context' && file?.endsWithLineBreak && nextNew <= newLineCount) {
        last.lines.push({
            kind: 'context',
            oldLineNumber: newLineCount + 1 + nextOld - nextNew,
            newLineNumber: newLineCount + 1,
            text: ''
        })
    }
    return pieces
}
