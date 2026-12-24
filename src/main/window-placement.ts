export interface Rectangle {
    x: number
    y: number
    width: number
    height: number
}

/** Where a window was. The bounds are the unmaximized ones. */
export interface WindowPlacement extends Rectangle {
    isMaximized: boolean
}

const TITLE_BAR_HEIGHT = 32
const MIN_VISIBLE_TITLE_BAR_WIDTH = 100
// Windows reports a window against a screen edge as slightly past the edge.
const EDGE_TOLERANCE = 16

export function isWindowPlacement(value: unknown): value is WindowPlacement {
    if (typeof value !== 'object' || value === null) return false
    const { x, y, width, height, isMaximized } = value as Record<string, unknown>
    return (
        [x, y, width, height].every(Number.isFinite) &&
        (width as number) > 0 &&
        (height as number) > 0 &&
        typeof isMaximized === 'boolean'
    )
}

/** `placements` with `placement` saved for `repositoryPath`, without the repositories that aren't in `keptPaths`. */
export function withPlacement(
    placements: Record<string, WindowPlacement>,
    repositoryPath: string,
    placement: WindowPlacement,
    keptPaths: readonly string[]
): Record<string, WindowPlacement> {
    const kept = new Set([...keptPaths, repositoryPath])
    return Object.fromEntries(
        Object.entries({ ...placements, [repositoryPath]: placement }).filter(([path]) => kept.has(path))
    )
}

function overlapLength(start: number, length: number, otherStart: number, otherLength: number): number {
    return Math.max(0, Math.min(start + length, otherStart + otherLength) - Math.max(start, otherStart))
}

function overlapArea(bounds: Rectangle, area: Rectangle): number {
    return (
        overlapLength(bounds.x, bounds.width, area.x, area.width) *
        overlapLength(bounds.y, bounds.height, area.y, area.height)
    )
}

function isUsableOn(bounds: Rectangle, area: Rectangle): boolean {
    return (
        overlapLength(bounds.x, bounds.width, area.x, area.width) >= MIN_VISIBLE_TITLE_BAR_WIDTH &&
        bounds.y >= area.y - EDGE_TOLERANCE &&
        bounds.y + TITLE_BAR_HEIGHT <= area.y + area.height &&
        bounds.width <= area.width + EDGE_TOLERANCE &&
        bounds.height <= area.height + EDGE_TOLERANCE
    )
}

function clamp(value: number, min: number, max: number): number {
    return Math.min(Math.max(value, min), max)
}

/**
 * The bounds to give a window saved at `saved`, so it can be reached on the screens there are now. `workAreas` are
 * the screens' work areas, the primary screen's first.
 */
export function usableBounds(saved: Rectangle, workAreas: readonly Rectangle[]): Rectangle {
    const { x, y, width, height } = saved
    const bounds = { x, y, width, height }
    if (workAreas.some((area) => isUsableOn(bounds, area))) return bounds

    const bestArea = workAreas.reduce((best, area) =>
        overlapArea(bounds, area) > overlapArea(bounds, best) ? area : best
    )
    const size = { width: Math.min(width, bestArea.width), height: Math.min(height, bestArea.height) }
    if (overlapArea(bounds, bestArea) === 0) {
        return {
            x: bestArea.x + Math.round((bestArea.width - size.width) / 2),
            y: bestArea.y + Math.round((bestArea.height - size.height) / 2),
            ...size
        }
    }
    return {
        x: clamp(x, bestArea.x, bestArea.x + bestArea.width - size.width),
        y: clamp(y, bestArea.y, bestArea.y + bestArea.height - size.height),
        ...size
    }
}
