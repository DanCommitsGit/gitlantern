import { useEffect, useRef, useState } from 'react'

interface PauseHandlers {
    onMouseEnter(): void
    onMouseLeave(): void
}

/**
 * Calls `close` once `milliseconds` have passed without the mouse over the element that has the returned handlers.
 * The time starts over when the mouse leaves. With null, never calls `close`.
 */
export function useCloseAfter(milliseconds: number | null, close: () => void): PauseHandlers {
    const [isHovered, setIsHovered] = useState(false)
    const latestClose = useRef(close)

    useEffect(() => {
        latestClose.current = close
    })

    useEffect(() => {
        if (milliseconds === null || isHovered) return
        const timer = setTimeout(() => latestClose.current(), milliseconds)
        return () => clearTimeout(timer)
    }, [milliseconds, isHovered])

    return {
        onMouseEnter: () => setIsHovered(true),
        onMouseLeave: () => setIsHovered(false)
    }
}
