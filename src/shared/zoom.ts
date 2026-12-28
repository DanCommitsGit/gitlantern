export type ZoomChange = 'in' | 'out' | 'reset'

const ZOOM_PERCENTS = [50, 67, 75, 80, 90, 100, 110, 125, 150, 175, 200]

/** The zoom percentage after `change` from `percent`. Stays at `percent` when there is no step further that way. */
export function nextZoomPercent(percent: number, change: ZoomChange): number {
    if (change === 'reset') return 100
    const next =
        change === 'in'
            ? ZOOM_PERCENTS.find((step) => step > percent)
            : ZOOM_PERCENTS.findLast((step) => step < percent)
    return next ?? percent
}
