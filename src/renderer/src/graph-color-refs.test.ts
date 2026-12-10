import { describe, expect, it } from 'vitest'
import { graphColorRefsOf, hasGraphColorRef } from './graph-color-refs'

describe('graphColorRefsOf', () => {
    it('lists the current branch, its upstream and the branch it was made from', () => {
        expect(
            graphColorRefsOf(
                { branchName: 'fix', upstream: 'origin/fix' },
                { kind: 'remote', name: 'origin/main' }
            )
        ).toEqual([
            { kind: 'head', name: 'fix' },
            { kind: 'remote', name: 'origin/fix' },
            { kind: 'remote', name: 'origin/main' }
        ])
    })

    it('leaves out a base that is the upstream or the branch itself', () => {
        expect(
            graphColorRefsOf(
                { branchName: 'main', upstream: 'origin/main' },
                { kind: 'remote', name: 'origin/main' }
            )
        ).toEqual([
            { kind: 'head', name: 'main' },
            { kind: 'remote', name: 'origin/main' }
        ])
        expect(
            graphColorRefsOf({ branchName: 'main', upstream: null }, { kind: 'branch', name: 'main' })
        ).toEqual([{ kind: 'head', name: 'main' }])
    })

    it('lists nothing when HEAD is not on a branch', () => {
        expect(
            graphColorRefsOf({ branchName: null, upstream: null }, { kind: 'remote', name: 'origin/main' })
        ).toEqual([])
    })
})

describe('hasGraphColorRef', () => {
    it('matches a ref by both kind and name', () => {
        const colorRefs = [{ kind: 'remote', name: 'origin/main' }] as const
        expect(hasGraphColorRef({ refs: [{ kind: 'remote', name: 'origin/main' }] }, colorRefs)).toBe(true)
        expect(hasGraphColorRef({ refs: [{ kind: 'branch', name: 'origin/main' }] }, colorRefs)).toBe(false)
        expect(hasGraphColorRef({ refs: [{ kind: 'tag', name: 'v1' }] }, colorRefs)).toBe(false)
    })
})
