import { useEffect, useRef, useState } from 'react'
import type { BranchComparison, ComparisonSummary } from '../../shared/branch-comparison'
import { NOTIFICATION_SOURCES } from '../../shared/notifications'
import { errorMessage } from './error-message'
import { raiseNotification, resolveNotifications } from './notifications/raise-notification'

interface LoadedSummary {
    comparison: BranchComparison
    summary: ComparisonSummary
}

// The counts and files of `comparison`, read again each time it is shown and each time `refreshCount` changes. Null
// until they arrive. Calls `onBranchGone` when the compared branch no longer exists.
export function useComparisonSummary(
    comparison: BranchComparison,
    isShown: boolean,
    refreshCount: number,
    onBranchGone: () => void
): ComparisonSummary | null {
    const [loaded, setLoaded] = useState<LoadedSummary | null>(null)
    const onBranchGoneRef = useRef(onBranchGone)

    useEffect(() => {
        onBranchGoneRef.current = onBranchGone
    })

    useEffect(() => {
        if (!isShown) return
        let isCurrent = true
        window.api.readComparisonSummary(comparison).then(
            (summary) => {
                if (!isCurrent) return
                resolveNotifications(NOTIFICATION_SOURCES.branchComparison)
                if (summary === null) onBranchGoneRef.current()
                else setLoaded({ comparison, summary })
            },
            (error) => {
                if (isCurrent) {
                    raiseNotification('error', errorMessage(error), NOTIFICATION_SOURCES.branchComparison)
                }
            }
        )
        return () => {
            isCurrent = false
        }
    }, [comparison, isShown, refreshCount])

    return loaded?.comparison === comparison ? loaded.summary : null
}
