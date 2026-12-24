// Builds a patch for `git apply` from one hunk of a diff, or from some of its changed lines.

import { orderPickedLines } from './picked-line-order'
import type { DiffLine } from './repository-types'

/**
 * forward applies the patch to the old side of the diff, as `git apply --cached` stages part of an unstaged diff.
 * reverse applies it to the new side, as `git apply -R` restores part of an unstaged diff or `git apply --cached -R`
 * unstages part of a staged one.
 */
export type PatchDirection = 'forward' | 'reverse'

export interface PatchFile {
    // The path in the working tree. A renamed file is patched under its new path only, so the rename stays as it is.
    path: string
    // The file mode git wrote for a new or deleted file, such as 100644.
    mode: string
    isNew: boolean
    isDeleted: boolean
}

export interface PatchHunk {
    oldStart: number
    oldCount: number
    newStart: number
    newCount: number
    // The hunk's lines as git wrote them, each starting with ' ', '-', '+' or '\', with any carriage return kept.
    lines: string[]
}

const NO_NEWLINE_LINE = '\\ No newline at end of file'

interface PatchLine {
    marker: ' ' | '-' | '+'
    text: string
    // The line is the last on the old or new side, and that side ends without a line break.
    oldEndsWithoutLineBreak: boolean
    newEndsWithoutLineBreak: boolean
}

function readLines(hunk: PatchHunk): { line: PatchLine; index: number }[] {
    const read: { line: PatchLine; index: number }[] = []
    hunk.lines.forEach((text, index) => {
        const marker = text[0]
        const previous = read.at(-1)?.line
        if (marker === '\\') {
            if (previous === undefined) return
            if (previous.marker !== '+') previous.oldEndsWithoutLineBreak = true
            if (previous.marker !== '-') previous.newEndsWithoutLineBreak = true
            return
        }
        if (marker !== ' ' && marker !== '-' && marker !== '+') {
            throw new Error(`Unexpected diff line: ${text}`)
        }
        read.push({
            line: {
                marker,
                text: text.slice(1),
                oldEndsWithoutLineBreak: false,
                newEndsWithoutLineBreak: false
            },
            index
        })
    })
    return read
}

const LINE_KINDS: Record<PatchLine['marker'], DiffLine['kind']> = {
    ' ': 'context',
    '-': 'removed',
    '+': 'added'
}

function asContext(line: PatchLine, side: 'old' | 'new'): PatchLine {
    const endsWithoutLineBreak = side === 'old' ? line.oldEndsWithoutLineBreak : line.newEndsWithoutLineBreak
    return {
        marker: ' ',
        text: line.text,
        oldEndsWithoutLineBreak: endsWithoutLineBreak,
        newEndsWithoutLineBreak: endsWithoutLineBreak
    }
}

// Forward keeps the old side as it is: an unpicked removal stays as context and an unpicked addition is left out.
// Reverse keeps the new side as it is, so the roles swap.
function pickLines(
    read: { line: PatchLine; index: number }[],
    picked: ReadonlySet<number> | null,
    direction: PatchDirection
): PatchLine[] {
    const keptMarker = direction === 'forward' ? '-' : '+'
    const ordered =
        picked === null
            ? read
            : orderPickedLines(
                  read,
                  ({ line }) => LINE_KINDS[line.marker],
                  ({ index }) => picked.has(index)
              )
    const result: PatchLine[] = []
    for (const { line, index } of ordered) {
        if (line.marker === ' ' || picked === null || picked.has(index)) result.push(line)
        else if (line.marker === keptMarker)
            result.push(asContext(line, direction === 'forward' ? 'old' : 'new'))
    }
    return result
}

const isOnOldSide = (line: PatchLine): boolean => line.marker !== '+'
const isOnNewSide = (line: PatchLine): boolean => line.marker !== '-'

// Leaving lines out can put lines after a last line with no line break. That line gets one on the written side, and a
// context line splits into - and + so the applied side still matches.
function fixLineBreaks(lines: PatchLine[], direction: PatchDirection): PatchLine[] {
    const writtenSide = direction === 'forward' ? 'new' : 'old'
    const isOnWrittenSide = writtenSide === 'new' ? isOnNewSide : isOnOldSide
    const result: PatchLine[] = []
    lines.forEach((line, position) => {
        const endsWithoutLineBreak =
            writtenSide === 'new' ? line.newEndsWithoutLineBreak : line.oldEndsWithoutLineBreak
        const isFollowed = lines.slice(position + 1).some(isOnWrittenSide)
        if (!endsWithoutLineBreak || !isFollowed) {
            result.push(line)
        } else if (line.marker !== ' ') {
            result.push({ ...line, oldEndsWithoutLineBreak: false, newEndsWithoutLineBreak: false })
        } else if (writtenSide === 'new') {
            result.push({ ...line, marker: '-', newEndsWithoutLineBreak: false })
            result.push({
                ...line,
                marker: '+',
                oldEndsWithoutLineBreak: false,
                newEndsWithoutLineBreak: false
            })
        } else {
            result.push({
                ...line,
                marker: '-',
                oldEndsWithoutLineBreak: false,
                newEndsWithoutLineBreak: false
            })
            result.push({ ...line, marker: '+', oldEndsWithoutLineBreak: false })
        }
    })
    return result
}

// The start of the side the patch writes. Git counts an empty side from the line before it.
function writtenStart(appliedStart: number, appliedCount: number, writtenCount: number): number {
    if (writtenCount === 0) return appliedCount === 0 ? appliedStart : Math.max(0, appliedStart - 1)
    return appliedCount === 0 ? appliedStart + 1 : appliedStart
}

// C-style quoting, which git apply reads. A quoted path with spaces can't be misread where the diff --git line splits.
const NAMED_ESCAPES: Record<string, string> = {
    '"': '\\"',
    '\\': '\\\\',
    '\t': '\\t',
    '\n': '\\n',
    '\r': '\\r'
}

function escapedCharacter(character: string): string {
    const code = character.charCodeAt(0)
    if (NAMED_ESCAPES[character] !== undefined) return NAMED_ESCAPES[character]
    return code < 0x20 || code === 0x7f ? `\\${code.toString(8).padStart(3, '0')}` : character
}

function quotedPath(prefixedPath: string): string {
    const characters = [...prefixedPath]
    const escaped = characters.map(escapedCharacter)
    const needsQuotes = /\s/.test(prefixedPath) || escaped.some((text, index) => text !== characters[index])
    return needsQuotes ? `"${escaped.join('')}"` : prefixedPath
}

function lineText(line: PatchLine): string {
    const endsWithoutLineBreak =
        line.marker === '-' ? line.oldEndsWithoutLineBreak : line.newEndsWithoutLineBreak
    return `${line.marker}${line.text}\n${endsWithoutLineBreak ? `${NO_NEWLINE_LINE}\n` : ''}`
}

/**
 * The patch for the picked lines of `hunk`, or for the whole hunk when `pickedLineIndexes` is null. Indexes count every
 * line of `hunk.lines`. Returns null when nothing picked is a change.
 */
export function buildPatch(
    file: PatchFile,
    hunk: PatchHunk,
    pickedLineIndexes: ReadonlySet<number> | null,
    direction: PatchDirection
): string | null {
    const lines = fixLineBreaks(pickLines(readLines(hunk), pickedLineIndexes, direction), direction)
    if (!lines.some((line) => line.marker !== ' ')) return null

    const oldCount = lines.filter(isOnOldSide).length
    const newCount = lines.filter(isOnNewSide).length
    const [oldStart, newStart] =
        direction === 'forward'
            ? [hunk.oldStart, writtenStart(hunk.oldStart, oldCount, newCount)]
            : [writtenStart(hunk.newStart, newCount, oldCount), hunk.newStart]

    // A side is missing when the file doesn't exist there, which for the written side means every line was picked.
    const oldIsMissing = file.isNew && (direction === 'forward' || oldCount === 0)
    const newIsMissing = file.isDeleted && (direction === 'reverse' || newCount === 0)

    const oldName = quotedPath(`a/${file.path}`)
    const newName = quotedPath(`b/${file.path}`)
    return [
        `diff --git ${oldName} ${newName}\n`,
        oldIsMissing ? `new file mode ${file.mode}\n` : '',
        newIsMissing ? `deleted file mode ${file.mode}\n` : '',
        `--- ${oldIsMissing ? '/dev/null' : oldName}\n`,
        `+++ ${newIsMissing ? '/dev/null' : newName}\n`,
        `@@ -${oldStart},${oldCount} +${newStart},${newCount} @@\n`,
        ...lines.map(lineText)
    ].join('')
}
