// Git's default length of a conflict marker, used when the conflict-marker-size attribute is unset.
export const DEFAULT_CONFLICT_MARKER_SIZE = 7

export type ConflictSegment =
    | { kind: 'text'; lines: string[] }
    // rawLines is the block as it is in the file, markers included, so an unresolved block is written back unchanged.
    | { kind: 'conflict'; ours: string[]; theirs: string[]; rawLines: string[] }

export interface ConflictText {
    segments: ConflictSegment[]
    lineBreak: '\n' | '\r\n'
    endsWithLineBreak: boolean
}

type MarkerKind = '<' | '|' | '=' | '>'

// A run of exactly `size` "<", "|" or ">" followed by a space or the end of the line, or exactly `size` "=" alone.
function markerKindOf(line: string, size: number): MarkerKind | null {
    const first = line[0]
    if (first === '=') return line === '='.repeat(size) ? '=' : null
    if (first !== '<' && first !== '|' && first !== '>') return null
    if (!line.startsWith(first.repeat(size))) return null
    const next = line[size]
    return next === undefined || next === ' ' ? first : null
}

function splitLines(text: string): { lines: string[]; endsWithLineBreak: boolean } {
    const lines = text.split('\n').map((line) => (line.endsWith('\r') ? line.slice(0, -1) : line))
    const endsWithLineBreak = lines.length > 1 && lines.at(-1) === ''
    if (endsWithLineBreak || text === '') lines.pop()
    return { lines, endsWithLineBreak }
}

export function hasConflictMarkers(text: string, markerSize: number): boolean {
    return splitLines(text).lines.some((line) => markerKindOf(line, markerSize) !== null)
}

export function parseConflictText(text: string, markerSize: number): ConflictText {
    const { lines, endsWithLineBreak } = splitLines(text)
    const segments: ConflictSegment[] = []
    let plainLines: string[] = []
    let block: { ours: string[]; theirs: string[]; rawLines: string[] } | null = null
    let part: 'ours' | 'base' | 'theirs' = 'ours'

    function addPlainLines(): void {
        if (plainLines.length > 0) segments.push({ kind: 'text', lines: plainLines })
        plainLines = []
    }

    for (const line of lines) {
        const marker = markerKindOf(line, markerSize)
        if (block === null) {
            if (marker === '<') {
                addPlainLines()
                block = { ours: [], theirs: [], rawLines: [line] }
                part = 'ours'
            } else {
                plainLines.push(line)
            }
            continue
        }

        block.rawLines.push(line)
        if (marker === '|' && part === 'ours') part = 'base'
        else if (marker === '=' && part !== 'theirs') part = 'theirs'
        else if (marker === '>' && part === 'theirs') {
            segments.push({ kind: 'conflict', ...block })
            block = null
        } else if (part === 'ours') block.ours.push(line)
        else if (part === 'theirs') block.theirs.push(line)
    }
    // A block that never ends isn't a conflict git wrote, so it stays as text.
    if (block !== null) plainLines.push(...block.rawLines)
    addPlainLines()

    return { segments, lineBreak: text.includes('\r\n') ? '\r\n' : '\n', endsWithLineBreak }
}

export function conflictCountOf(conflictText: ConflictText): number {
    return conflictText.segments.filter((segment) => segment.kind === 'conflict').length
}

export function joinConflictText(conflictText: ConflictText): string {
    const lines = conflictText.segments.flatMap((segment) =>
        segment.kind === 'text' ? segment.lines : segment.rawLines
    )
    if (lines.length === 0) return ''
    return lines.join(conflictText.lineBreak) + (conflictText.endsWithLineBreak ? conflictText.lineBreak : '')
}

export type ConflictChoice = 'ours' | 'theirs' | 'both'

// Replaces one conflict block with the lines picked, joined to the text around it.
export function pickConflictSide(
    conflictText: ConflictText,
    index: number,
    choice: ConflictChoice
): ConflictText {
    const block = conflictText.segments[index]
    if (block?.kind !== 'conflict') return conflictText
    const picked = { ours: block.ours, theirs: block.theirs, both: [...block.ours, ...block.theirs] }[choice]
    return replaceTextAt(conflictText, index, picked)
}

export function editConflictText(conflictText: ConflictText, index: number, lines: string[]): ConflictText {
    return replaceTextAt(conflictText, index, lines)
}

function replaceTextAt(conflictText: ConflictText, index: number, lines: string[]): ConflictText {
    const segments: ConflictSegment[] = []
    conflictText.segments.forEach((segment, segmentIndex) => {
        const next: ConflictSegment = segmentIndex === index ? { kind: 'text', lines } : segment
        const previous = segments.at(-1)
        if (next.kind === 'text' && previous?.kind === 'text') {
            segments[segments.length - 1] = { kind: 'text', lines: [...previous.lines, ...next.lines] }
        } else {
            segments.push(next)
        }
    })
    return { ...conflictText, segments }
}
