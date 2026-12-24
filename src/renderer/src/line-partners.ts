import { changeRuns } from '../../shared/change-runs'
import type { DiffLine } from '../../shared/repository-types'
import type { AlignedHunk } from './diff-alignment'

const wordsOf = (line: DiffLine): string[] => line.text.match(/[\p{L}\p{N}_]+/gu) ?? []

function shareAWord(first: DiffLine, second: DiffLine): boolean {
    const words = new Set(wordsOf(first))
    return wordsOf(second).some((word) => words.has(word))
}

/**
 * Maps each new line to the old line it replaces, as indexes into the hunk's lines. A change with as many new lines as
 * old ones replaces them in order. In any other change, a new line replaces the old line beside it in Split when the
 * two share a word, and otherwise replaces none.
 */
export function oldPartners({ lines, rows }: AlignedHunk): Map<number, number> {
    const indexes = new Map(lines.map((line, index) => [line, index]))
    const besideInSplit = new Map(
        rows.flatMap(({ oldLine, newLine }) =>
            oldLine !== null && newLine !== null && shareAWord(oldLine, newLine)
                ? [[indexes.get(newLine), indexes.get(oldLine)]]
                : []
        )
    )
    const partners = new Map<number, number>()
    for (const { removed, added } of changeRuns(lines.map((line) => line.kind))) {
        added.forEach((addedIndex, position) => {
            const partner =
                removed.length === added.length ? removed[position] : besideInSplit.get(addedIndex)
            // Split can show a new line beside an old line of another change.
            if (partner !== undefined && removed.includes(partner)) partners.set(addedIndex, partner)
        })
    }
    return partners
}
