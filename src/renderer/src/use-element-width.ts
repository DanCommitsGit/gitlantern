import { useEffect, useState, type RefObject } from 'react'

export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
    const [width, setWidth] = useState(0)

    useEffect(() => {
        const element = ref.current
        if (element === null) return
        // A hidden element measures 0 wide. Keep the last width so DiffView doesn't switch from Split to Unified while hidden.
        const observer = new ResizeObserver(([entry]) => {
            if (entry.contentRect.width > 0) setWidth(entry.contentRect.width)
        })
        observer.observe(element)
        return () => observer.disconnect()
    }, [ref])

    return width
}
