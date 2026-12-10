import { useEffect, useState } from 'react'
import type { CommitRef } from '../../shared/history-types'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'

/** The branch `branchName` was made from; null until the base is read, when no base is found, or when HEAD is not on a branch. */
export function useBranchBase(branchName: string | null): CommitRef | null {
    const [base, setBase] = useState<{ branchName: string; base: CommitRef | null } | null>(null)

    useEffect(() => {
        if (branchName === null) return
        let isCurrent = true
        window.api.readBranchBase(branchName).then(
            (nextBase) => isCurrent && setBase({ branchName, base: nextBase }),
            (error) => raiseNotification('error', errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [branchName])

    return base !== null && base.branchName === branchName ? base.base : null
}
