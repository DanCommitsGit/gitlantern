import { useEffect, useState } from 'react'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'

/** Whether the commit HEAD is on has a commit before it. False until git has answered. */
export function useHasHeadParent(headHash: string | null): boolean {
    const [hashWithParent, setHashWithParent] = useState<string | null>(null)

    useEffect(() => {
        if (headHash === null) return
        let isCurrent = true
        // The first page of the branch's log starts at HEAD.
        window.api.readCommitLog('this-branch', '', 0, 1).then(
            ({ commits }) => {
                const head = commits.find((commit) => commit.hash === headHash)
                if (isCurrent && head !== undefined && head.parentHashes.length > 0) {
                    setHashWithParent(headHash)
                }
            },
            (error: unknown) => raiseNotification('error', errorMessage(error))
        )
        return () => {
            isCurrent = false
        }
    }, [headHash])

    return headHash !== null && hashWithParent === headHash
}
