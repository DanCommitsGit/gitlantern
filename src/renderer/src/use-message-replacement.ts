import { useState } from 'react'
import type { CommitMessage } from '../../shared/commit-message'

export interface PendingReplacement {
    message: CommitMessage
    // What the message is, for the dialog, such as "the template".
    name: string
}

export interface MessageReplacement {
    // The message that will replace the form's message once the person confirms, or null when none is waiting.
    pending: PendingReplacement | null
    // Replaces the form's message right away when it is empty or already the same, and otherwise waits for confirm
    // or cancel.
    replace(next: CommitMessage, name: string): void
    confirm(): void
    cancel(): void
}

function hasText(message: CommitMessage): boolean {
    return message.summary.trim() !== '' || message.description.trim() !== ''
}

export function useMessageReplacement(
    message: CommitMessage,
    setMessage: (message: CommitMessage) => void
): MessageReplacement {
    const [pending, setPending] = useState<PendingReplacement | null>(null)
    return {
        pending,
        replace: (next, name) => {
            const isSame = next.summary === message.summary && next.description === message.description
            if (hasText(message) && !isSame) setPending({ message: next, name })
            else setMessage(next)
        },
        confirm: () => {
            if (pending !== null) setMessage(pending.message)
            setPending(null)
        },
        cancel: () => setPending(null)
    }
}
