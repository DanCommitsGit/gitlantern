import type { GraphLineShape, GraphSpacing } from '../../shared/settings'
import type { GraphEdge } from './commit-graph'

const FIRST_LANE_CENTER = 10
const LANE_WIDTHS: Record<GraphSpacing, number> = { compact: 12, normal: 16, roomy: 22 }
// Written out in full so Tailwind finds them.
const LINE_STROKES = [
    'stroke-lane-0',
    'stroke-lane-1',
    'stroke-lane-2',
    'stroke-lane-3',
    'stroke-lane-4',
    'stroke-lane-5',
    'stroke-lane-6',
    'stroke-lane-7'
]
const LINE_FILLS = [
    'fill-lane-0',
    'fill-lane-1',
    'fill-lane-2',
    'fill-lane-3',
    'fill-lane-4',
    'fill-lane-5',
    'fill-lane-6',
    'fill-lane-7'
]
const LINE_LABELS = [
    'border-lane-0 text-lane-0 bg-lane-0/15',
    'border-lane-1 text-lane-1 bg-lane-1/15',
    'border-lane-2 text-lane-2 bg-lane-2/15',
    'border-lane-3 text-lane-3 bg-lane-3/15',
    'border-lane-4 text-lane-4 bg-lane-4/15',
    'border-lane-5 text-lane-5 bg-lane-5/15',
    'border-lane-6 text-lane-6 bg-lane-6/15',
    'border-lane-7 text-lane-7 bg-lane-7/15'
]
// Lanes past this are cut off, so a tangled history can't push the commit messages out of view.
const MAX_SHOWN_COLUMNS = 12

export const DOT_RADIUS = 4
export const HEAD_RING_RADIUS = 6.5

/**
 * A bend from a commit's dot to another lane: it ends `reach` rows lower, and its two handles are placed as a share
 * of the distance across (x) and of a row's height (y).
 */
interface BendShape {
    reach: number
    firstHandle: readonly [number, number]
    secondHandle: readonly [number, number]
}

const SQUARE: BendShape = { reach: 0, firstHandle: [1, 0], secondHandle: [1, 0] }
const ROUNDED: BendShape = { reach: 0.5, firstHandle: [1, 0], secondHandle: [1, 0] }
const STRAIGHT: BendShape = { reach: 0.5, firstHandle: [1 / 3, 1 / 6], secondHandle: [2 / 3, 1 / 3] }
const CURVE: BendShape = { reach: 1, firstHandle: [0, 0.5], secondHandle: [1, 0.5] }
const DEEP_CURVE: BendShape = { reach: 1, firstHandle: [0, 1.2], secondHandle: [1, -0.2] }

function halfwayBetween(first: BendShape, second: BendShape): BendShape {
    const halfway = (a: number, b: number): number => (a + b) / 2
    return {
        reach: halfway(first.reach, second.reach),
        firstHandle: [
            halfway(first.firstHandle[0], second.firstHandle[0]),
            halfway(first.firstHandle[1], second.firstHandle[1])
        ],
        secondHandle: [
            halfway(first.secondHandle[0], second.secondHandle[0]),
            halfway(first.secondHandle[1], second.secondHandle[1])
        ]
    }
}

const BEND_SHAPES: Record<GraphLineShape, BendShape> = {
    'square-corners': SQUARE,
    'rounded-corners': ROUNDED,
    'soft-corners': halfwayBetween(ROUNDED, STRAIGHT),
    straight: STRAIGHT,
    'gentle-curves': halfwayBetween(STRAIGHT, CURVE),
    curves: CURVE,
    'full-curves': halfwayBetween(CURVE, DEEP_CURVE),
    'deep-curves': DEEP_CURVE
}

export interface GraphGeometry {
    laneWidth: number
    rowHeight: number
    lineShape: GraphLineShape
    // Where a line to a parent that isn't loaded yet stops.
    bottom: number
}

export function laneWidthOf(spacing: GraphSpacing): number {
    return LANE_WIDTHS[spacing]
}

export function laneCenter(column: number, laneWidth: number): number {
    return FIRST_LANE_CENTER + column * laneWidth
}

export function rowCenter(row: number, rowHeight: number): number {
    return row * rowHeight + rowHeight / 2
}

export function lineStrokeClass(color: number): string {
    return LINE_STROKES[color % LINE_STROKES.length]
}

export function lineFillClass(color: number): string {
    return LINE_FILLS[color % LINE_FILLS.length]
}

export function lineLabelClass(color: number): string {
    return LINE_LABELS[color % LINE_LABELS.length]
}

export function graphWidth(columnCount: number, laneWidth: number): number {
    return laneCenter(Math.min(columnCount, MAX_SHOWN_COLUMNS) - 1, laneWidth) + FIRST_LANE_CENTER
}

/** The SVG path of a line from a commit's dot down its lane to its parent's dot. */
export function edgePath(edge: GraphEdge, geometry: GraphGeometry): string {
    const { laneWidth, rowHeight } = geometry
    const shape = BEND_SHAPES[geometry.lineShape]
    const startX = laneCenter(edge.fromColumn, laneWidth)
    const startY = rowCenter(edge.fromRow, rowHeight)
    const laneX = laneCenter(edge.lane, laneWidth)
    const endY = edge.toRow === null ? geometry.bottom : rowCenter(edge.toRow, rowHeight)
    const departs = edge.fromColumn !== edge.lane
    const arrives = edge.toColumn !== null && edge.toColumn !== edge.lane

    // Two bends that wouldn't fit between the dots are both shortened.
    const wantedHeight = ((departs ? 1 : 0) + (arrives ? 1 : 0)) * shape.reach * rowHeight
    const available = endY - startY
    const rowUnit = wantedHeight > available ? (rowHeight * available) / wantedHeight : rowHeight
    const bendHeight = shape.reach * rowUnit
    const pointAt = (
        dotX: number,
        dotY: number,
        [across, down]: readonly [number, number],
        direction: number
    ): string => `${dotX + across * (laneX - dotX)} ${dotY + direction * down * rowUnit}`

    let path = `M${startX} ${startY}`
    if (departs) {
        path += `C${pointAt(startX, startY, shape.firstHandle, 1)} ${pointAt(startX, startY, shape.secondHandle, 1)} ${laneX} ${startY + bendHeight}`
    }
    if (!arrives) return `${path}V${endY}`

    // Drawn like a bend leaving the parent's dot upward, then reversed.
    const endX = laneCenter(edge.toColumn as number, laneWidth)
    return `${path}V${endY - bendHeight}C${pointAt(endX, endY, shape.secondHandle, -1)} ${pointAt(endX, endY, shape.firstHandle, -1)} ${endX} ${endY}`
}
