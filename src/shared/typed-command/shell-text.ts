import { scanLine, type ScannedLine, type TypedCommandOptions } from './split-words'

/** How many backslashes to write for each one that sh has to keep, by position in the line. */
function backslashCounts(
    line: ScannedLine,
    backtickDepth: number,
    counts = new Map<number, number>()
): Map<number, number> {
    const depth = backtickDepth + (line.isInBackticks ? 1 : 0)
    for (const { index, isInSingleQuotes } of line.keptBackslashes) {
        // sh halves backslashes inside backticks before reading the command there, even in single quotes.
        counts.set(index, (isInSingleQuotes ? 1 : 2) * 2 ** depth)
    }
    for (const substitution of line.substitutions) backslashCounts(substitution, depth, counts)
    return counts
}

/** The line to give sh so that git receives the words that `scanLine` reports. */
export function textForShell(text: string, options: TypedCommandOptions): string {
    if (options.platform !== 'win32') return text
    const counts = backslashCounts(scanLine(text, options), 0)
    return text.replaceAll('\\', (backslash, index: number) => backslash.repeat(counts.get(index) ?? 1))
}
