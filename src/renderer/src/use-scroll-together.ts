import { useRef } from 'react'

/** Scroll containers that follow each other: scrolling one scrolls the others to the same place. */
export function useScrollTogether(): {
    register(index: number): (element: HTMLElement | null) => void
    onScroll(event: React.UIEvent<HTMLElement>): void
} {
    const elements = useRef<(HTMLElement | null)[]>([])

    return {
        register: (index) => (element) => {
            elements.current[index] = element
        },
        onScroll: (event) => {
            const { scrollTop, scrollLeft } = event.currentTarget
            for (const element of elements.current) {
                // Setting the same position fires no scroll event, so the others don't echo it back.
                if (element === null || element === event.currentTarget) continue
                if (element.scrollTop !== scrollTop) element.scrollTop = scrollTop
                if (element.scrollLeft !== scrollLeft) element.scrollLeft = scrollLeft
            }
        }
    }
}
