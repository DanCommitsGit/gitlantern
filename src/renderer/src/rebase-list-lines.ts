import {
    isFold,
    placeFixups,
    type RebaseAction,
    type RebaseLine,
    type RebaseList
} from '../../shared/rebase-list'

// The lines of the list on screen, oldest first, and how they carry over to the same branch listed again.

// Where a line sits in a list of remaining commits. The lines of a list not yet started have neither property.
export interface StretchPlace {
    // Rows move only among the lines that have their number.
    stretch?: number
    // The first commit of this line's stretch has nothing to be squashed into.
    noEarlierCommit?: true
}

// `commitHash` names the line. For a command, which is no commit, it holds the command's id.
export type ListLine = (
    | RebaseLine
    // A merge that is shown but isn't made again, which the other rows can pass.
    | { kind: 'left-out'; commitHash: string }
    // A line that isn't a commit, which the other rows can pass. `text` is what the row shows.
    | {
          kind: 'command'
          commitHash: string
          text: string
          // The command an `exec` line runs. Left out for a line of git's list such as `break`, which can't be changed.
          command?: string
          // Set for a command added to a list that isn't started yet, which can be moved.
          added?: { afterHash: string | null; isSkipped: boolean }
      }
    // The commit git stopped at, which rows can be squashed into.
    | { kind: 'stopped'; commitHash: string }
) &
    StretchPlace

export type AppliedLine = RebaseLine & StretchPlace

/** The commit and merge lines, dropped ones included, with the stopped commit as one that is picked. */
export function appliedLines(lines: readonly ListLine[]): AppliedLine[] {
    return lines.flatMap((line): AppliedLine[] => {
        if (line.kind === 'left-out' || line.kind === 'command') return []
        if (line.kind !== 'stopped') return [line]
        const { commitHash, stretch } = line
        return [{ kind: 'commit', action: 'pick', commitHash, message: null, stretch }]
    })
}

// Adds each of `source` that `items` lacks after the nearest item that comes before it in `source`.
function insertMissing<Item>(
    items: readonly Item[],
    source: readonly Item[],
    keyOf: (item: Item) => string
): Item[] {
    const merged = [...items]
    const keys = new Set(merged.map(keyOf))
    let previousKey: string | null = null
    for (const item of source) {
        const key = keyOf(item)
        if (!keys.has(key)) {
            const after = merged.findIndex((candidate) => keyOf(candidate) === previousKey)
            merged.splice(after + 1, 0, item)
            keys.add(key)
        }
        previousKey = key
    }
    return merged
}

const hashOf = (line: ListLine): string => line.commitHash

export function openingLinesOf(list: RebaseList): ListLine[] {
    const rows = [...list.rows].reverse()
    const inHistory: ListLine[] = rows.map((row) => {
        if (row.leftOut !== null) return { kind: 'left-out', commitHash: row.hash }
        if (row.isMerge) return { kind: 'merge', commitHash: row.hash }
        const action = row.isAlreadyThere ? 'drop' : 'pick'
        return { kind: 'commit', action, commitHash: row.hash, message: null }
    })
    if (!list.placesFixups) return inHistory
    const placed = placeFixups(rows).map((line): ListLine =>
        line.kind === 'merge' ? line : { ...line, message: null }
    )
    return insertMissing(placed, inHistory, hashOf)
}

export interface Arrangement {
    openingLines: ListLine[]
    lines: ListLine[]
    // Every commit listed so far, in the order of `lines` and of `openingLines`, so that a row that goes away comes
    // back where it was.
    order: string[]
    openingOrder: string[]
    // The actions someone chose, by commit hash.
    ownActions: ReadonlyMap<string, RebaseAction>
    // The action each commit opened with when last listed in git's order, or first listed in a chosen one.
    settledOpenings: ReadonlyMap<string, RebaseAction>
}

// `openings` with the action each of `lines` has, only filling gaps unless `replaces`.
function settled(
    openings: ReadonlyMap<string, RebaseAction>,
    lines: readonly ListLine[],
    replaces: boolean
): Map<string, RebaseAction> {
    const result = new Map(openings)
    for (const line of lines) {
        if (line.kind === 'commit' && (replaces || !result.has(line.commitHash))) {
            result.set(line.commitHash, line.action)
        }
    }
    return result
}

export function openedArrangement(list: RebaseList): Arrangement {
    const openingLines = openingLinesOf(list)
    const order = openingLines.map(hashOf)
    return {
        openingLines,
        lines: openingLines,
        order,
        openingOrder: order,
        ownActions: new Map(),
        settledOpenings: settled(new Map(), openingLines, true)
    }
}

// Keeps each row on its side of the merges that are made again.
function withinMerges(order: string[], openingLines: readonly ListLine[]): string[] {
    const places = new Map<string, number>()
    let mergeCount = 0
    for (const line of openingLines) {
        if (line.kind === 'merge') mergeCount++
        places.set(line.commitHash, line.kind === 'merge' ? mergeCount - 0.5 : mergeCount)
    }
    return order.toSorted((first, second) => places.get(first)! - places.get(second)!)
}

function hasSameCommits(lines: readonly ListLine[], list: RebaseList): boolean {
    const listed = new Set(lines.map(hashOf))
    return lines.length === list.rows.length && list.rows.every((row) => listed.has(row.hash))
}

/**
 * `previous` for the same branch listed again, keeping the order and actions someone chose. `stayOpening` is how the
 * list opened with no place picked, which it opens as again while it holds the same commits.
 */
export function rearranged(previous: Arrangement, list: RebaseList, stayOpening: ListLine[]): Arrangement {
    const isStayList = list.onto === null && hasSameCommits(stayOpening, list)
    const openingLines = isStayList ? stayOpening : openingLinesOf(list)
    const listed = new Map(openingLines.map((line) => [line.commitHash, line]))
    const newOrder = openingLines.map(hashOf)
    const keepListed = (order: string[]): string[] => order.filter((hash) => listed.has(hash))
    const remember = (order: string[], former: string[]): string[] =>
        insertMissing(order, former, (hash) => hash)

    const order = remember(previous.lines.map(hashOf), previous.order)
    const openingOrder = remember(previous.openingLines.map(hashOf), previous.openingOrder)
    const isReordered = order.some((hash, index) => hash !== openingOrder[index])
    const shownOrder = isReordered
        ? withinMerges(
              insertMissing(keepListed(order), newOrder, (hash) => hash),
              openingLines
          )
        : newOrder
    const { ownActions } = previous
    // Show older commits can have added rows since the last listing.
    const openedBefore = settled(previous.settledOpenings, previous.openingLines, false)
    const lines = shownOrder.map((hash) => {
        const line = listed.get(hash)!
        if (line.kind !== 'commit') return line
        // In a chosen order, a fixup put in place could go into another commit than the one it names.
        const isNewFold = !isStayList && isReordered && isFold(line) && openedBefore.get(hash) === 'pick'
        return { ...line, action: ownActions.get(hash) ?? (isNewFold ? 'pick' : line.action) }
    })
    return {
        openingLines,
        lines,
        order: remember(shownOrder, order),
        openingOrder: remember(newOrder, openingOrder),
        ownActions,
        settledOpenings: settled(openedBefore, openingLines, !isReordered)
    }
}
