import { useState } from 'react'
import type { Operation } from '../../shared/repository-types'
import { isSameMessage } from './rebase-list-request'
import type { CommitMessage } from './use-amend'

/**
 * Changes when git stops somewhere new, such as at the next commit of a rebase. Committing or amending at a pause
 * leaves it the same.
 */
export function stopKeyOf(operation: Operation | null): string | null {
    if (operation === null) return null
    const pause = operation.pause === undefined ? '' : ` paused ${operation.stepsDone}`
    return `${operation.kind} ${operation.theirsName} ${operation.stoppedAt?.shortHash ?? ''}${pause}`
}

/**
 * The form's message once git has prepared another one at the same stop: the new one, unless the form's was edited.
 */
export function followPreparedMessage(
    form: CommitMessage,
    previous: CommitMessage | null,
    prepared: CommitMessage | null
): CommitMessage {
    if (previous === null || prepared === null || !isSameMessage(form, previous)) return form
    return prepared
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
    const prepared = operation?.message ?? null
    const [filled, setFilled] = useState({ stopKey: null as string | null, prepared })
    if (stopKey !== filled.stopKey) {
        setFilled({ stopKey, prepared })
        if (filled.stopKey === null) setTypedMessage(message)
        setMessage(prepared ?? typedMessage)
    } else if (prepared && !(filled.prepared && isSameMessage(prepared, filled.prepared))) {
        setFilled({ stopKey, prepared })
        setMessage(followPreparedMessage(message, filled.prepared, prepared))
    }
    return [message, setMessage, setTypedMessage]
}
