export interface GraphRow {
    column: number
    // The color number of the line the commit sits on.
    color: number
    // How many lanes the row's dot and lines reach across, counted from the left.
    laneCount: number
}

/** The line from a commit down to one of its parents. */
export interface GraphEdge {
    fromRow: number
    fromColumn: number
    // The column the line runs down between the two commits.
    lane: number
    // null when the parent isn't loaded yet. The line then runs to the bottom of the graph.
    toRow: number | null
    toColumn: number | null
    color: number
}

export interface CommitGraph {
    rows: GraphRow[]
    edges: GraphEdge[]
    columnCount: number
}

export const LINE_COLOR_COUNT = 8

// Stands in for a parent's color until every row is laid out.
const UNDECIDED_COLOR = -1

export interface GraphNode {
    hash: string
    parentHashes: readonly string[]
    // Takes its first parent's color instead of a new one, so adding the row doesn't change any other line's color.
    takesParentColor?: boolean
    // Takes a new color for itself and the line below it, instead of the color of the line that reaches it.
    startsColor?: boolean
}

function firstFreeLane(lanes: readonly (GraphEdge | null)[]): number {
    const freeLane = lanes.indexOf(null)
    return freeLane === -1 ? lanes.length : freeLane
}

/**
 * Gives each commit a column and draws a line from it to each parent. A line keeps its own lane until it reaches
 * its parent, so a branch bends back into the commit it started from. Commits must come with no parent before its
 * children, the order `git log --topo-order` prints.
 */
export function layoutCommitGraph(commits: readonly GraphNode[]): CommitGraph {
    // The line each lane is drawing down to a parent, or null for a free lane.
    const lanes: (GraphEdge | null)[] = []
    const awaitedHashes: (string | null)[] = []
    const edges: GraphEdge[] = []
    let nextColor = 0
    const takeColor = (): number => nextColor++ % LINE_COLOR_COUNT

    const rows = commits.map((commit, rowIndex) => {
        const waitingLanes = awaitedHashes.flatMap((hash, lane) => (hash === commit.hash ? [lane] : []))
        const column = waitingLanes[0] ?? firstFreeLane(lanes)
        const waitingColor = waitingLanes
            .map((lane) => (lanes[lane] as GraphEdge).color)
            .find((laneColor) => laneColor !== UNDECIDED_COLOR)
        const color = commit.startsColor
            ? takeColor()
            : (waitingColor ??
              (commit.takesParentColor && commit.parentHashes.length > 0 ? UNDECIDED_COLOR : takeColor()))

        for (const lane of waitingLanes) {
            const edge = lanes[lane] as GraphEdge
            edge.toRow = rowIndex
            edge.toColumn = column
            lanes[lane] = null
            awaitedHashes[lane] = null
        }

        commit.parentHashes.forEach((parentHash, parentIndex) => {
            const lane = parentIndex === 0 ? column : firstFreeLane(lanes)
            const edge: GraphEdge = {
                fromRow: rowIndex,
                fromColumn: column,
                lane,
                toRow: null,
                toColumn: null,
                color: parentIndex === 0 ? color : takeColor()
            }
            edges.push(edge)
            lanes[lane] = edge
            awaitedHashes[lane] = parentHash
        })

        return { column, color, laneCount: column + 1 }
    })

    for (const edge of edges) {
        if (edge.color !== UNDECIDED_COLOR) continue
        edge.color = edge.toRow === null ? takeColor() : rows[edge.toRow].color
        rows[edge.fromRow].color = edge.color
    }

    for (const edge of edges) {
        const lastRow = edge.toRow ?? rows.length - 1
        for (let rowIndex = edge.fromRow; rowIndex <= lastRow; rowIndex++) {
            rows[rowIndex].laneCount = Math.max(rows[rowIndex].laneCount, edge.lane + 1)
        }
    }

    const columnCount = Math.max(
        rows.length > 0 ? 1 : 0,
        ...rows.map((row) => row.column + 1),
        ...edges.map((edge) => edge.lane + 1)
    )
    return { rows, edges, columnCount }
}
