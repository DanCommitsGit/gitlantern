import type { DiffLine } from '../../shared/repository-types'
import type { WordSegment } from './diff-alignment'
import type { WordLine } from './diff-rows'
import type { CodeToken } from './shiki-tokens'

/** Part of a line's text, with the token style it takes when it has one. */
export interface CodeSpan {
    text: string
    style?: Record<string, string>
}

/** The tokens of a diff line, or undefined when it has none. */
export type TokensOf = (line: DiffLine) => CodeToken[] | undefined

/** A whole version of the file, split into lines, with the tokens of each line. */
export interface FileTokens {
    lines: string[]
    tokens: CodeToken[][]
}

/**
 * Finds each diff line's tokens by its line number in the file versions. A line whose text differs from the file's
 * line at that number, such as one that changed on disk after git read the diff, has none.
 */
export function tokensByLineNumber(oldFile: FileTokens | null, newFile: FileTokens | null): TokensOf {
    const tokensAt = (
        file: FileTokens | null,
        lineNumber: number | null,
        text: string
    ): CodeToken[] | undefined =>
        file !== null && lineNumber !== null && file.lines[lineNumber - 1] === text
            ? file.tokens[lineNumber - 1]
            : undefined
    return (line) => {
        if (line.kind === 'no-newline') return undefined
        // An unchanged line in a diff that ignores whitespace can show either version's spacing.
        return (
            (line.kind === 'removed' ? undefined : tokensAt(newFile, line.newLineNumber, line.text)) ??
            tokensAt(oldFile, line.oldLineNumber, line.text)
        )
    }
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
    tokensOf: TokensOf
): SegmentSpans[] {
    const tokens = tokensOf(line)
    if (segments === undefined) return [{ kind: 'common', spans: spansBetween(line.text, tokens) }]
    let offset = 0
    return segments.map((segment) => {
        const start = offset
        offset += segment.text.length
        return { kind: segment.kind, spans: spansBetween(line.text, tokens, start, offset) }
    })
}

/** The segments of a Words line split into token spans, each colored from the version of the line it shows. */
export function wordLineSpans(line: WordLine, tokensOf: TokensOf): SegmentSpans[] {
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
                : spansBetween(source.text, tokensOf(source), start, start + segment.text.length)
        return { kind: segment.kind, spans }
    })
}
