import { describe, expect, it } from 'vitest'
import { nextZoomPercent } from './zoom'

describe('nextZoomPercent', () => {
    it('moves one step in or out', () => {
        expect(nextZoomPercent(100, 'in')).toBe(110)
        expect(nextZoomPercent(100, 'out')).toBe(90)
    })

    it('goes from between two steps to the next one that way', () => {
        expect(nextZoomPercent(131, 'in')).toBe(150)
        expect(nextZoomPercent(131, 'out')).toBe(125)
    })

    it('stays put past the first and last steps', () => {
        expect(nextZoomPercent(200, 'in')).toBe(200)
        expect(nextZoomPercent(50, 'out')).toBe(50)
        // Zoom in keeps a zoom above 200% saved by an earlier version.
        expect(nextZoomPercent(249, 'in')).toBe(249)
    })

    it('returns to 100', () => {
        expect(nextZoomPercent(175, 'reset')).toBe(100)
    })
})
