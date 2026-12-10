import { useState } from 'react'
import type { CommitMessage } from '../../shared/commit-message'
import type { LastCommit } from '../../shared/commit-options'

export type { CommitMessage }

export interface AmendState {
    amend: boolean
    // The commit being amended, once it has been read.
    lastCommit: LastCommit | null
    // True while the form still shows the last commit's message unchanged.
    keepsMessage: boolean
    setAmend(amend: boolean): Promise<void>
    clear(): void
}

// Ticking Amend fills the form with the last commit's message, and unticking it puts back what was typed before.
export function useAmend(message: CommitMessage, setMessage: (message: CommitMessage) => void): AmendState {
    const [amend, setAmendState] = useState(false)
    const [lastCommit, setLastCommit] = useState<LastCommit | null>(null)
    const [typedMessage, setTypedMessage] = useState<CommitMessage | null>(null)

    async function setAmend(nextAmend: boolean): Promise<void> {
        setAmendState(nextAmend)
        if (nextAmend) {
            let commit: LastCommit
            try {
                commit = await window.api.readLastCommit()
            } catch (error) {
                setAmendState(false)
                throw error
            }
            setLastCommit(commit)
            setTypedMessage(message)
            setMessage({ summary: commit.summary, description: commit.description })
        } else {
            setLastCommit(null)
            if (typedMessage !== null) setMessage(typedMessage)
            setTypedMessage(null)
        }
    }

    return {
        amend,
        lastCommit,
        keepsMessage:
            amend &&
            lastCommit !== null &&
            message.summary === lastCommit.summary &&
            message.description.trim() === lastCommit.description.trim(),
        setAmend,
        clear: () => {
            setAmendState(false)
            setLastCommit(null)
            setTypedMessage(null)
        }
    }
}
