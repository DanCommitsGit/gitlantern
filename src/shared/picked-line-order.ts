// Git lists a run's removed lines before its added lines. A patch built from some of them in that order can leave a
// kept line on the wrong side of a picked one, so the lines are reordered first. Removed lines keep their order among
// themselves, and so do added lines, so both sides of the diff stay as they were.

import { changeRuns, type ChangeRun } from './change-runs'
import type { DiffLine } from './repository-types'

type IsPicked = (index: number) => boolean

// Lines the two sides up by position. Neighbouring positions picked the same way stay together, and where only the new
// lines are picked, they go above the old lines.
function lineUpByPosition({ removed, added }: ChangeRun, isPicked: IsPicked): number[] {
    const isPickedAt = (side: number[], position: number): boolean =>
        position < side.length && isPicked(side[position])
    const length = Math.max(removed.length, added.length)
    const order: number[] = []
    let start = 0
    while (start < length) {
        const isRemovedPicked = isPickedAt(removed, start)
        const isAddedPicked = isPickedAt(added, start)
        let end = start + 1
        while (
            end < length &&
            isPickedAt(removed, end) === isRemovedPicked &&
            isPickedAt(added, end) === isAddedPicked
        ) {
            end++
        }
        const removedPart = removed.slice(start, end)
        const addedPart = added.slice(start, end)
        order.push(
            ...(isAddedPicked && !isRemovedPicked
                ? [...addedPart, ...removedPart]
                : [...removedPart, ...addedPart])
        )
        start = end
    }
    return order
}

// Picked new lines take the picked old lines' places, and the lines after the last pair line up by position.
function pairInPickOrder({ removed, added }: ChangeRun, isPicked: IsPicked): number[] {
    const pickedRemoved = removed.filter(isPicked)
    const pickedAdded = added.filter(isPicked)
    const order: number[] = []
    let nextRemoved = 0
    let nextAdded = 0
    for (let pair = 0; pair < Math.min(pickedRemoved.length, pickedAdded.length); pair++) {
        const removedPosition = removed.indexOf(pickedRemoved[pair])
        const addedPosition = added.indexOf(pickedAdded[pair])
        order.push(
            ...removed.slice(nextRemoved, removedPosition),
            ...added.slice(nextAdded, addedPosition),
            pickedRemoved[pair],
            pickedAdded[pair]
        )
        nextRemoved = removedPosition + 1
        nextAdded = addedPosition + 1
    }
    const rest = { removed: removed.slice(nextRemoved), added: added.slice(nextAdded) }
    return [...order, ...lineUpByPosition(rest, isPicked)]
}

function orderRun(run: ChangeRun, isPicked: IsPicked): number[] {
    const hasPickedRemoved = run.removed.some(isPicked)
    const hasPickedAdded = run.added.some(isPicked)
    // Every new line picked and no old one: they go after the old lines, as git lists them.
    if (!hasPickedRemoved && run.added.every(isPicked)) return [...run.removed, ...run.added]
    // With more new lines than old, or fewer, lines in the same position don't belong together.
    if (hasPickedRemoved && hasPickedAdded && run.removed.length !== run.added.length) {
        return pairInPickOrder(run, isPicked)
    }
    return lineUpByPosition(run, isPicked)
}

/** `lines` in the order a patch of the picked ones needs. */
export function orderPickedLines<Line>(
    lines: readonly Line[],
    kindOf: (line: Line) => DiffLine['kind'],
    isPicked: (line: Line) => boolean
): Line[] {
    const ordered = [...lines]
    for (const run of changeRuns(lines.map(kindOf))) {
        const slots = [...run.removed, ...run.added]
        orderRun(run, (index) => isPicked(lines[index])).forEach((from, position) => {
            ordered[slots[position]] = lines[from]
        })
    }
    return ordered
}
