import { useEffect, useRef, useState } from 'react'
import type { CommitMessage } from '../../shared/commit-message'
import type { LastCommit } from '../../shared/commit-options'
import { isSameMessage } from './rebase-list-request'

export type { CommitMessage }

export interface AmendState {
    amend: boolean
    // The commit being amended, once it has been read.
    lastCommit: LastCommit | null
    // True while the form still shows the last commit's message unchanged.
    keepsMessage: boolean
    // What unticking Amend puts back in the form, or null when unticking leaves the form as it is.
    typedMessage: CommitMessage | null
    setAmend(amend: boolean): Promise<void>
    clear(): void
}

// Ticking Amend fills the form with the last commit's message, and unticking it puts back what was typed before.
// Text typed while the last commit is still being read stays in the form.
export function useAmend(message: CommitMessage, setMessage: (message: CommitMessage) => void): AmendState {
    const [amend, setAmendState] = useState(false)
    const [lastCommit, setLastCommit] = useState<LastCommit | null>(null)
    const [typedMessage, setTypedMessage] = useState<CommitMessage | null>(null)
    // Goes up each time Amend is ticked or unticked, so a last commit read before that doesn't fill the form.
    const changeCount = useRef(0)
    const latestMessage = useRef(message)
    useEffect(() => {
        latestMessage.current = message
    })

    async function setAmend(nextAmend: boolean): Promise<void> {
        const change = ++changeCount.current
        setAmendState(nextAmend)
        if (nextAmend) {
            let commit: LastCommit
            try {
                commit = await window.api.readLastCommit()
            } catch (error) {
                setAmendState(false)
                throw error
            }
            if (change !== changeCount.current) return
            setLastCommit(commit)
            if (!isSameMessage(latestMessage.current, message)) return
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
        typedMessage,
        setAmend,
        clear: () => {
            changeCount.current++
            setAmendState(false)
            setLastCommit(null)
            setTypedMessage(null)
        }
    }
}
