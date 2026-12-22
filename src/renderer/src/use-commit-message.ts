import { useState } from 'react'
import type { Operation } from '../../shared/repository-types'
import type { CommitMessage } from './use-amend'

/**
 * Changes when git stops somewhere new, such as at the next commit of a rebase. Committing or amending at a pause
 * leaves it the same.
 */
export function stopKeyOf(operation: Operation | null): string | null {
    if (operation === null) return null
    const pause = operation.pause === undefined ? '' : ` paused ${operation.pause.commitsLeft}`
    return `${operation.kind} ${operation.theirsName} ${operation.stoppedAt?.shortHash ?? ''}${pause}`
}

/**
 * The commit form's message, starting from the saved draft. It becomes the message git prepared each time git stops
 * in a merge, rebase, cherry-pick or revert, and goes back to what was typed before once git is done. The third
 * value replaces what comes back.
 */
export function useCommitMessage(
    operation: Operation | null,
    savedDraft: CommitMessage
): [CommitMessage, (message: CommitMessage) => void, (message: CommitMessage) => void] {
    const [message, setMessage] = useState(savedDraft)
    const [typedMessage, setTypedMessage] = useState(savedDraft)
    const stopKey = stopKeyOf(operation)
    const [filledForStop, setFilledForStop] = useState<string | null>(null)
    if (stopKey !== filledForStop) {
        setFilledForStop(stopKey)
        if (filledForStop === null) setTypedMessage(message)
        setMessage(operation?.message ?? typedMessage)
    }
    return [message, setMessage, setTypedMessage]
}
