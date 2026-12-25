export interface PausableTimer {
    pause(): void
    /** Runs again once every pause has been resumed. */
    resume(): void
    stop(): void
}

/** Calls `onExpire` after `milliseconds` that weren't paused. */
export function startPausableTimer(milliseconds: number, onExpire: () => void): PausableTimer {
    let remaining = milliseconds
    let startedAt = Date.now()
    let timeout = setTimeout(onExpire, remaining)
    let pauses = 0
    return {
        pause() {
            if (pauses++ > 0) return
            clearTimeout(timeout)
            remaining -= Date.now() - startedAt
        },
        resume() {
            if (--pauses > 0) return
            startedAt = Date.now()
            timeout = setTimeout(onExpire, remaining)
        },
        stop() {
            clearTimeout(timeout)
            pauses = Infinity
        }
    }
}
