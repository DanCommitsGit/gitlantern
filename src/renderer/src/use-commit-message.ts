import { useState } from 'react'
import type { Operation } from '../../shared/repository-types'
import type { CommitMessage } from './use-amend'

const EMPTY_MESSAGE: CommitMessage = { summary: '', description: '' }

// Changes when git stops somewhere new, such as at the next commit of a rebase.
function stopKeyOf(operation: Operation | null): string | null {
    return operation && `${operation.kind} ${operation.theirsName} ${operation.stoppedAt?.shortHash ?? ''}`
}

/**
 * The commit form's message. It becomes the message git prepared each time git stops in a merge, rebase,
 * cherry-pick or revert, and clears once git is done.
 */
export function useCommitMessage(
    operation: Operation | null
): [CommitMessage, (message: CommitMessage) => void] {
    const [message, setMessage] = useState(EMPTY_MESSAGE)
    const stopKey = stopKeyOf(operation)
    const [filledForStop, setFilledForStop] = useState<string | null>(null)
    if (stopKey !== filledForStop) {
        setFilledForStop(stopKey)
        setMessage(operation?.message ?? EMPTY_MESSAGE)
    }
    return [message, setMessage]
}
