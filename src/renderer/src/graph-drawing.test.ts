import { describe, expect, it } from 'vitest'
import type { GraphEdge } from './commit-graph'
import { edgePath } from './graph-drawing'

const geometry = { laneWidth: 16, rowHeight: 28, bottom: 280 }

function edge(changes: Partial<GraphEdge>): GraphEdge {
    return { fromRow: 0, fromColumn: 0, lane: 0, toRow: 1, toColumn: 0, color: 0, ...changes }
}

describe('edgePath', () => {
    it('draws a line in one lane straight down to the parent', () => {
        expect(edgePath(edge({ toRow: 3 }), { ...geometry, lineShape: 'curves' })).toBe('M10 14V98')
    })

    it('leaves the dot sideways with square corners', () => {
        expect(edgePath(edge({ lane: 1, toColumn: 1 }), { ...geometry, lineShape: 'square-corners' })).toBe(
            'M10 14C26 14 26 14 26 14V42'
        )
    })

    it('shortens both bends when they would not fit between the dots', () => {
        expect(edgePath(edge({ lane: 1, toColumn: 0 }), { ...geometry, lineShape: 'curves' })).toBe(
            'M10 14C10 21 26 21 26 28V28C26 35 10 35 10 42'
        )
    })

    it('runs to the bottom when the parent is not loaded yet', () => {
        expect(edgePath(edge({ toRow: null, toColumn: null }), { ...geometry, lineShape: 'curves' })).toBe(
            'M10 14V280'
        )
    })
})
