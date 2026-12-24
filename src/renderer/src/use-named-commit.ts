import { useEffect, useState } from 'react'
import type { NamedCommit } from '../../shared/gitlantern-api'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'

/**
 * The commit whose hash is or starts with `hash`, read once `hash` has stayed the same for `delayMilliseconds`. null
 * while that isn't read, and when `hash` is null or names no commit.
 */
export function useNamedCommit(hash: string | null, delayMilliseconds = 0): NamedCommit | null {
    const [read, setRead] = useState<{ hash: string; commit: NamedCommit | null } | null>(null)
    useEffect(() => {
        if (hash === null) return
        let isCurrent = true
        const timer = setTimeout(() => {
            window.api.readNamedCommit({ kind: 'commit', name: hash }).then(
                (commit) => isCurrent && setRead({ hash, commit }),
                (error) => raiseNotification('error', errorMessage(error))
            )
        }, delayMilliseconds)
        return () => {
            isCurrent = false
            clearTimeout(timer)
        }
    }, [hash, delayMilliseconds])
    return read !== null && read.hash === hash ? read.commit : null
}
