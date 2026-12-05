import { useEffect, useState } from 'react'
import { logError } from './report-errors'

// People who committed to the repository, read once when `needed` first becomes true.
export function useAuthors(needed: boolean): string[] {
    const [authors, setAuthors] = useState<string[] | null>(null)

    useEffect(() => {
        if (!needed || authors !== null) return
        window.api.readAuthors().then(setAuthors, (error: unknown) => {
            logError(error)
            setAuthors([])
        })
    }, [needed, authors])

    return authors ?? []
}
