import { describe, expect, it } from 'vitest'
import { layoutCommitGraph } from './commit-graph'

describe('layoutCommitGraph', () => {
    it('keeps a straight history in one column and one color', () => {
        const graph = layoutCommitGraph([
            { hash: 'c', parentHashes: ['b'] },
            { hash: 'b', parentHashes: ['a'] },
            { hash: 'a', parentHashes: [] }
        ])

        expect(graph.rows).toEqual([
            { column: 0, color: 0, laneCount: 1 },
            { column: 0, color: 0, laneCount: 1 },
            { column: 0, color: 0, laneCount: 1 }
        ])
        expect(graph.edges).toEqual([
            { fromRow: 0, fromColumn: 0, lane: 0, toRow: 1, toColumn: 0, color: 0 },
            { fromRow: 1, fromColumn: 0, lane: 0, toRow: 2, toColumn: 0, color: 0 }
        ])
        expect(graph.columnCount).toBe(1)
    })

    it('keeps a merged branch in its own lane down to the commit it started from', () => {
        const graph = layoutCommitGraph([
            { hash: 'merge', parentHashes: ['main', 'side'] },
            { hash: 'main', parentHashes: ['base'] },
            { hash: 'side', parentHashes: ['base'] },
            { hash: 'base', parentHashes: [] }
        ])

        expect(graph.rows.map((row) => row.column)).toEqual([0, 0, 1, 0])
        expect(graph.rows[2].color).not.toBe(graph.rows[0].color)
        expect(graph.edges).toContainEqual({
            fromRow: 0,
            fromColumn: 0,
            lane: 1,
            toRow: 2,
            toColumn: 1,
            color: graph.rows[2].color
        })
        // The side branch's line bends into base in base's own row, keeping the side branch's color.
        expect(graph.edges).toContainEqual({
            fromRow: 2,
            fromColumn: 1,
            lane: 1,
            toRow: 3,
            toColumn: 0,
            color: graph.rows[2].color
        })
        expect(graph.columnCount).toBe(2)
        expect(graph.rows.map((row) => row.laneCount)).toEqual([2, 2, 2, 2])
    })

    it('counts only the lanes a row reaches across', () => {
        const graph = layoutCommitGraph([
            { hash: 'merge', parentHashes: ['main', 'side'] },
            { hash: 'side', parentHashes: ['main'] },
            { hash: 'main', parentHashes: ['base'] },
            { hash: 'base', parentHashes: [] }
        ])

        expect(graph.rows.map((row) => row.laneCount)).toEqual([2, 2, 2, 1])
    })

    it('puts a second branch tip in its own column and color', () => {
        const graph = layoutCommitGraph([
            { hash: 'tip-one', parentHashes: ['base'] },
            { hash: 'tip-two', parentHashes: ['base'] },
            { hash: 'base', parentHashes: [] }
        ])

        expect(graph.rows).toEqual([
            { column: 0, color: 0, laneCount: 1 },
            { column: 1, color: 1, laneCount: 2 },
            { column: 0, color: 0, laneCount: 2 }
        ])
        expect(graph.edges[1]).toEqual({
            fromRow: 1,
            fromColumn: 1,
            lane: 1,
            toRow: 2,
            toColumn: 0,
            color: 1
        })
    })

    it('reuses a lane once its line has ended, with a new color', () => {
        const graph = layoutCommitGraph([
            { hash: 'main-tip', parentHashes: ['main-root'] },
            { hash: 'old-root', parentHashes: [] },
            { hash: 'other-tip', parentHashes: ['other-root'] },
            { hash: 'main-root', parentHashes: [] },
            { hash: 'other-root', parentHashes: [] }
        ])

        expect(graph.rows.map((row) => row.column)).toEqual([0, 1, 1, 0, 1])
        expect(graph.rows[2].color).not.toBe(graph.rows[1].color)
    })

    it('runs a line to the end of the log when its parent is not loaded yet', () => {
        const graph = layoutCommitGraph([{ hash: 'tip', parentHashes: ['not-loaded'] }])

        expect(graph.edges).toEqual([
            { fromRow: 0, fromColumn: 0, lane: 0, toRow: null, toColumn: null, color: 0 }
        ])
    })

    it('has no columns for an empty log', () => {
        expect(layoutCommitGraph([])).toEqual({ rows: [], edges: [], columnCount: 0 })
    })
})
