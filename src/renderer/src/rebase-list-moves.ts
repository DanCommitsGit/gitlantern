import type { RebaseLine } from '../../shared/rebase-list'

// Moves of rows within a list held oldest first. A row never passes a merge, and a merge never moves.

/** The first index of the run of rows between merges that holds `commitHash`, and the index just past it. */
export function stretchBounds(
    lines: readonly RebaseLine[],
    commitHash: string
): { first: number; end: number } {
    const index = lines.findIndex((line) => line.commitHash === commitHash)
    let first = index
    while (first > 0 && lines[first - 1].kind === 'commit') first--
    let end = index + 1
    while (end < lines.length && lines[end].kind === 'commit') end++
    return { first, end }
}

/** Moves each of `commitHashes` one place, toward the newest row when `step` is 1 and the oldest when it is -1. */
export function stepLines(
    lines: readonly RebaseLine[],
    commitHashes: ReadonlySet<string>,
    step: 1 | -1
): RebaseLine[] {
    const moved = [...lines]
    const isMoving = (line: RebaseLine): boolean =>
        line.kind === 'commit' && commitHashes.has(line.commitHash)
    // The row nearest the edge moved toward goes first, so the rows behind it can follow.
    for (let count = 0; count < moved.length; count++) {
        const index = step === 1 ? moved.length - 1 - count : count
        const neighbor = moved[index + step]
        if (!isMoving(moved[index]) || neighbor === undefined) continue
        if (neighbor.kind === 'merge' || isMoving(neighbor)) continue
        moved[index + step] = moved[index]
        moved[index] = neighbor
    }
    return moved
}

/**
 * Puts `commitHashes` together, in their order, at the gap before index `gap`. The hashes must all be rows of one
 * stretch between merges, and `gap` is kept inside that stretch.
 */
export function moveLinesToGap(
    lines: readonly RebaseLine[],
    commitHashes: ReadonlySet<string>,
    gap: number
): RebaseLine[] {
    const [someHash] = commitHashes
    if (someHash === undefined) return [...lines]
    const { first, end } = stretchBounds(lines, someHash)
    const target = Math.min(end, Math.max(first, gap))
    const isMoving = (line: RebaseLine): boolean => commitHashes.has(line.commitHash)
    return [
        ...lines.slice(0, target).filter((line) => !isMoving(line)),
        ...lines.filter(isMoving),
        ...lines.slice(target).filter((line) => !isMoving(line))
    ]
}
