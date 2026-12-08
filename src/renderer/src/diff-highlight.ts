import type { DiffHunk, DiffLine } from '../../shared/repository-types'
import type { CodeToken } from './code-highlighter'
import type { WordSegment } from './diff-alignment'
import type { DiffPiece } from './diff-context'
import type { WordLine } from './diff-rows'

/** Part of a line's text, with the token style it takes when it has one. */
export interface CodeSpan {
    text: string
    style?: Record<string, string>
}

/**
 * The shown lines of each version of the file, in order. Unchanged lines are in both. Lines git left out are
 * missing, so a comment or string that began in them isn't recognized.
 */
export function codeSides(pieces: DiffPiece[], hunks: DiffHunk[]): { old: DiffLine[]; new: DiffLine[] } {
    const sides = { old: [] as DiffLine[], new: [] as DiffLine[] }
    for (const piece of pieces) {
        const lines =
            piece.kind === 'context' ? piece.lines : piece.kind === 'hunk' ? hunks[piece.hunkIndex].lines : []
        for (const line of lines) {
            if (line.kind !== 'added' && line.kind !== 'no-newline') sides.old.push(line)
            if (line.kind !== 'removed' && line.kind !== 'no-newline') sides.new.push(line)
        }
    }
    return sides
}

/** `text` from `start` to `end`, split where its tokens start and end. Without tokens it is one plain span. */
export function spansBetween(
    text: string,
    tokens: CodeToken[] | undefined,
    start = 0,
    end = text.length
): CodeSpan[] {
    if (tokens === undefined) return [{ text: text.slice(start, end) }]
    const spans: CodeSpan[] = []
    let covered = start
    for (const token of tokens) {
        const from = Math.max(covered, token.offset)
        const to = Math.min(end, token.offset + token.text.length)
        if (from >= to) continue
        if (from > covered) spans.push({ text: text.slice(covered, from) })
        spans.push({ text: text.slice(from, to), style: token.style })
        covered = to
    }
    if (covered < end) spans.push({ text: text.slice(covered, end) })
    return spans
}

/** A word segment of a line split into token spans. */
export interface SegmentSpans {
    kind: WordSegment['kind']
    spans: CodeSpan[]
}

/** The segments of `line` split into token spans, or the whole line as one common segment when `segments` is undefined. */
export function segmentSpans(
    line: DiffLine,
    segments: WordSegment[] | undefined,
    lineTokens: Map<DiffLine, CodeToken[]>
): SegmentSpans[] {
    const tokens = lineTokens.get(line)
    if (segments === undefined) return [{ kind: 'common', spans: spansBetween(line.text, tokens) }]
    let offset = 0
    return segments.map((segment) => {
        const start = offset
        offset += segment.text.length
        return { kind: segment.kind, spans: spansBetween(line.text, tokens, start, offset) }
    })
}

/** The segments of a Words line split into token spans, each colored from the version of the line it shows. */
export function wordLineSpans(line: WordLine, lineTokens: Map<DiffLine, CodeToken[]>): SegmentSpans[] {
    let oldOffset = 0
    let newOffset = 0
    return line.segments.map((segment) => {
        const source = segment.kind === 'removed' ? line.oldLine : (line.newLine ?? line.oldLine)
        const start = source === line.newLine ? newOffset : oldOffset
        if (segment.kind !== 'added') oldOffset += segment.text.length
        if (segment.kind !== 'removed') newOffset += segment.text.length
        const spans =
            source === null
                ? [{ text: segment.text }]
                : spansBetween(source.text, lineTokens.get(source), start, start + segment.text.length)
        return { kind: segment.kind, spans }
    })
}
