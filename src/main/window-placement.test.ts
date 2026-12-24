import { describe, expect, it } from 'vitest'
import { usableBounds, withPlacement } from './window-placement'

const primary = { x: 0, y: 0, width: 1920, height: 1040 }
const secondary = { x: 1920, y: 0, width: 1280, height: 1000 }
const workAreas = [primary, secondary]

describe('usableBounds', () => {
    it.each([
        { x: 100, y: 100, width: 1360, height: 840 },
        { x: -8, y: -8, width: 1936, height: 1056 },
        { x: 2000, y: 50, width: 1000, height: 700 },
        { x: -1200, y: 0, width: 1360, height: 840 }
    ])('keeps reachable bounds %o', (bounds) => {
        expect(usableBounds(bounds, workAreas)).toEqual(bounds)
    })

    it('moves a window inside the screen it overlaps most', () => {
        expect(usableBounds({ x: 3150, y: 500, width: 1000, height: 700 }, workAreas)).toEqual({
            x: 2200,
            y: 300,
            width: 1000,
            height: 700
        })
    })

    it('shrinks a window that is too big for its screen', () => {
        expect(usableBounds({ x: 2000, y: 0, width: 1800, height: 1200 }, workAreas)).toEqual({
            x: 1920,
            y: 0,
            width: 1280,
            height: 1000
        })
    })

    it('moves a window down when its title bar is above the screen', () => {
        expect(usableBounds({ x: 100, y: -300, width: 1000, height: 700 }, workAreas).y).toBe(0)
    })

    it('centers a window that is on no screen on the primary one', () => {
        expect(usableBounds({ x: -4000, y: 3000, width: 1000, height: 640 }, workAreas)).toEqual({
            x: 460,
            y: 200,
            width: 1000,
            height: 640
        })
    })
})

describe('withPlacement', () => {
    it('saves the placement and drops repositories that are no longer kept', () => {
        const placement = { x: 0, y: 0, width: 1000, height: 700, isMaximized: false }

        expect(
            withPlacement({ recent: placement, forgotten: placement }, 'open', placement, ['recent'])
        ).toEqual({ recent: placement, open: placement })
    })
})
