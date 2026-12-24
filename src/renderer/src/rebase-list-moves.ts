import type { ListLine } from './rebase-list-lines'

// Moves of rows within a list. A row never passes a merge or leaves its stretch, and a merge never moves.

/** The first index of the run of rows that `commitHash` can move within, and the index just past it. */
export function stretchBounds(
    lines: readonly ListLine[],
    commitHash: string
): { first: number; end: number } {
    const index = lines.findIndex((line) => line.commitHash === commitHash)
    // A command can go anywhere.
    if (lines[index].kind === 'command') return { first: 0, end: lines.length }
    const canPass = (line: ListLine): boolean =>
        line.kind !== 'merge' && line.stretch === lines[index].stretch
    let first = index
    while (first > 0 && canPass(lines[first - 1])) first--
    let end = index + 1
    while (end < lines.length && canPass(lines[end])) end++
    return { first, end }
}

/** Moves each of `commitHashes` one place, toward the newest row when `step` is 1 and the oldest when it is -1. */
export function stepLines(
    lines: readonly ListLine[],
    commitHashes: ReadonlySet<string>,
    step: 1 | -1
): ListLine[] {
    const moved = [...lines]
    const isMoving = (line: ListLine): boolean => line.kind === 'commit' && commitHashes.has(line.commitHash)
    // The row nearest the edge moved toward goes first, so the rows behind it can follow.
    for (let count = 0; count < moved.length; count++) {
        const index = step === 1 ? moved.length - 1 - count : count
        const neighbor = moved[index + step]
        if (!isMoving(moved[index]) || neighbor === undefined) continue
        if (neighbor.kind === 'merge' || neighbor.stretch !== moved[index].stretch || isMoving(neighbor))
            continue
        moved[index + step] = moved[index]
        moved[index] = neighbor
    }
    return moved
}

/**
 * Puts `commitHashes` together, in their order, at the gap before index `gap`. The hashes must all be rows of one
 * stretch, and `gap` is kept inside that stretch.
 */
export function moveLinesToGap(
    lines: readonly ListLine[],
    commitHashes: ReadonlySet<string>,
    gap: number
): ListLine[] {
    const [someHash] = commitHashes
    if (someHash === undefined) return [...lines]
    const { first, end } = stretchBounds(lines, someHash)
    const target = Math.min(end, Math.max(first, gap))
    const isMoving = (line: ListLine): boolean => commitHashes.has(line.commitHash)
    return [
        ...lines.slice(0, target).filter((line) => !isMoving(line)),
        ...lines.filter(isMoving),
        ...lines.slice(target).filter((line) => !isMoving(line))
    ]
}
