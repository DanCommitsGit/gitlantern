import { useState } from 'react'
import type { Operation } from '../../shared/repository-types'
import type { CommitMessage } from './use-amend'

// Changes when git stops somewhere new, such as at the next commit of a rebase.
function stopKeyOf(operation: Operation | null): string | null {
    return operation && `${operation.kind} ${operation.theirsName} ${operation.stoppedAt?.shortHash ?? ''}`
}

/**
 * The commit form's message, starting from the saved draft. It becomes the message git prepared each time git stops
 * in a merge, rebase, cherry-pick or revert, and goes back to what was typed before once git is done.
 */
export function useCommitMessage(
    operation: Operation | null,
    savedDraft: CommitMessage
): [CommitMessage, (message: CommitMessage) => void] {
    const [message, setMessage] = useState(savedDraft)
    const [typedMessage, setTypedMessage] = useState(savedDraft)
    const stopKey = stopKeyOf(operation)
    const [filledForStop, setFilledForStop] = useState<string | null>(null)
    if (stopKey !== filledForStop) {
        setFilledForStop(stopKey)
        if (filledForStop === null) setTypedMessage(message)
        setMessage(operation?.message ?? typedMessage)
    }
    return [message, setMessage]
}
