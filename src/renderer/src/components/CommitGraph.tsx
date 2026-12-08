import { useId } from 'react'
import type { GraphLineShape } from '../../../shared/settings'
import type { CommitGraph as CommitGraphLayout } from '../commit-graph'
import {
    DOT_RADIUS,
    HEAD_RING_RADIUS,
    edgePath,
    graphWidth,
    laneCenter,
    lineFillClass,
    lineStrokeClass,
    rowCenter
} from '../graph-drawing'

export interface GraphDot {
    isMerge: boolean
    // The commit HEAD points to.
    isHead: boolean
    // The dot of the Uncommitted changes row, a dashed ring.
    isUncommitted?: boolean
}

interface CommitGraphProps {
    graph: CommitGraphLayout
    // One for each row of the graph.
    dots: readonly GraphDot[]
    laneWidth: number
    rowHeight: number
    lineShape: GraphLineShape
    className?: string
}

/** The lines and dots of every row, drawn as one picture so a bend can run on into the next row. */
export function CommitGraph({
    graph,
    dots,
    laneWidth,
    rowHeight,
    lineShape,
    className
}: CommitGraphProps): React.JSX.Element {
    const maskId = useId()
    const height = graph.rows.length * rowHeight
    const geometry = { laneWidth, rowHeight, lineShape, bottom: height }

    return (
        <svg
            className={`pointer-events-none ${className ?? ''}`}
            width={graphWidth(graph.columnCount, laneWidth)}
            height={height}
            aria-hidden="true"
        >
            {/* Cuts a hole in the lines under each merge dot and dashed ring, so they are hollow. */}
            <mask id={maskId} maskUnits="userSpaceOnUse">
                <rect width="100%" height="100%" fill="white" />
                {graph.rows.map((row, index) =>
                    dots[index].isMerge || dots[index].isUncommitted ? (
                        <circle
                            key={index}
                            cx={laneCenter(row.column, laneWidth)}
                            cy={rowCenter(index, rowHeight)}
                            r={DOT_RADIUS - 1}
                            fill="black"
                        />
                    ) : null
                )}
            </mask>
            <g mask={`url(#${maskId})`}>
                {graph.edges.map((edge, index) => (
                    <path
                        key={index}
                        className={`graph-line ${lineStrokeClass(edge.color)}`}
                        d={edgePath(edge, geometry)}
                    />
                ))}
            </g>
            {graph.rows.map((row, index) => {
                const centerX = laneCenter(row.column, laneWidth)
                const centerY = rowCenter(index, rowHeight)
                const { isMerge, isHead, isUncommitted } = dots[index]
                return (
                    <g key={index}>
                        {isHead && (
                            <circle
                                className={`graph-ring ${lineStrokeClass(row.color)}`}
                                cx={centerX}
                                cy={centerY}
                                r={HEAD_RING_RADIUS}
                            />
                        )}
                        {isMerge || isUncommitted ? (
                            <circle
                                className={`graph-ring ${isUncommitted ? '[stroke-dasharray:2_1.5]' : ''} ${lineStrokeClass(row.color)}`}
                                cx={centerX}
                                cy={centerY}
                                r={DOT_RADIUS - 0.75}
                            />
                        ) : (
                            <circle
                                className={lineFillClass(row.color)}
                                cx={centerX}
                                cy={centerY}
                                r={DOT_RADIUS}
                            />
                        )}
                    </g>
                )
            })}
        </svg>
    )
}
