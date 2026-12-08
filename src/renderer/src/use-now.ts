import { useEffect, useState } from 'react'

const REFRESH_MILLISECONDS = 30_000

/** The current time in milliseconds, updated every 30 seconds so "5 min ago" text moves on. */
export function useNow(): number {
    const [now, setNow] = useState(() => Date.now())

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), REFRESH_MILLISECONDS)
        return () => clearInterval(timer)
    }, [])

    return now
}
