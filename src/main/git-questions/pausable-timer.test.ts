import { afterEach, describe, expect, it, vi } from 'vitest'
import { startPausableTimer } from './pausable-timer'

afterEach(() => {
    vi.useRealTimers()
})

describe('startPausableTimer', () => {
    it('counts only the time it is not paused', () => {
        vi.useFakeTimers()
        const onExpire = vi.fn()
        const timer = startPausableTimer(1000, onExpire)

        vi.advanceTimersByTime(600)
        timer.pause()
        timer.pause()
        vi.advanceTimersByTime(5000)
        timer.resume()
        vi.advanceTimersByTime(5000)
        expect(onExpire).not.toHaveBeenCalled()
        timer.resume()
        vi.advanceTimersByTime(399)
        expect(onExpire).not.toHaveBeenCalled()
        vi.advanceTimersByTime(1)

        expect(onExpire).toHaveBeenCalledTimes(1)
    })
})
