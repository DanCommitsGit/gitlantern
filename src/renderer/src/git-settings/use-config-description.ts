import { useEffect, useState } from 'react'

const descriptions = new Map<string, Promise<string | null>>()

function describe(key: string): Promise<string | null> {
    let description = descriptions.get(key)
    if (description === undefined) {
        description = window.api.readGitConfigDescription(key).catch(() => null)
        descriptions.set(key, description)
    }
    return description
}

/** The description of a key, read the first time `isWanted` is true. Undefined while it is being read, null when git's documentation has none. */
export function useConfigDescription(key: string, isWanted: boolean): string | null | undefined {
    const [loaded, setLoaded] = useState<{ key: string; description: string | null } | null>(null)
    useEffect(() => {
        if (!isWanted) return
        let isCurrent = true
        void describe(key).then((description) => {
            if (isCurrent) setLoaded({ key, description })
        })
        return () => {
            isCurrent = false
        }
    }, [key, isWanted])
    return loaded?.key === key ? loaded.description : undefined
}
