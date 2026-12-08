import { useEffect, useState } from 'react'
import { logError } from './report-errors'

/**
 * Which of `paths` are in the working tree, read once each time `paths` changes; null until the answer arrives.
 * shortcut: a file created or deleted after the read keeps its old answer until `paths` changes.
 */
export function useExistingPaths(paths: string[] | null): Set<string> | null {
    const [existing, setExisting] = useState<{ paths: string[]; found: Set<string> } | null>(null)

    useEffect(() => {
        if (paths === null) return
        let isCurrent = true
        window.api.readExistingPaths(paths).then(
            (found) => {
                if (isCurrent) setExisting({ paths, found: new Set(found) })
            },
            (error: unknown) => logError(error)
        )
        return () => {
            isCurrent = false
        }
    }, [paths])

    return existing?.paths === paths ? existing.found : null
}
