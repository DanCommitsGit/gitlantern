import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { CommandRecord } from '../../shared/command-record'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

interface Loaded<Result> {
    key: string
    result: Result
}

/**
 * The result of `read` for `key`, read while `isShown`, again each time `key` or `refreshCount` changes. null until
 * the result for the current key arrives. Each key's command goes into the command history once. `read` is not called
 * while `key` is null. A change of `requestKey` also reads again, and the earlier result stays until the new one
 * arrives.
 */
export function useRecordedRead<Result extends { record: CommandRecord }>(
    key: string | null,
    read: () => Promise<Result>,
    isShown: boolean,
    refreshCount: number,
    onRecord: (record: CommandRecord) => void,
    notificationSource: string,
    requestKey = ''
): Result | null {
    const [loaded, setLoaded] = useState<Loaded<Result> | null>(null)
    const recordedKey = useRef<string | null>(null)
    const readLatest = useEffectEvent(read)
    const recordLatest = useEffectEvent(onRecord)

    useEffect(() => {
        if (!isShown || key === null) return
        let isCurrent = true
        readLatest().then(
            (result) => {
                if (!isCurrent) return
                setLoaded({ key, result })
                resolveNotifications(notificationSource)
                if (recordedKey.current !== key) recordLatest(result.record)
                recordedKey.current = key
            },
            (error) => {
                if (isCurrent) raiseNotification('error', errorMessage(error), notificationSource)
            }
        )
        return () => {
            isCurrent = false
        }
    }, [key, requestKey, isShown, refreshCount, notificationSource])

    return loaded !== null && loaded.key === key ? loaded.result : null
}
