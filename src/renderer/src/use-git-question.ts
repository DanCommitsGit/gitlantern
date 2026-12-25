import { useEffect, useState } from 'react'
import type { GitQuestion } from '../../shared/git-questions'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'

/** The question git is asking in this window, or null. */
export function useGitQuestion(): GitQuestion | null {
    const [question, setQuestion] = useState<GitQuestion | null>(null)

    useEffect(() => {
        let hasChanged = false
        const stopListening = window.api.onGitQuestion((next) => {
            hasChanged = true
            setQuestion(next)
        })
        // A question can be waiting from before the window loaded.
        window.api.readGitQuestion().then(
            (waiting) => {
                if (!hasChanged) setQuestion(waiting)
            },
            (error: unknown) => raiseNotification('error', errorMessage(error))
        )
        return stopListening
    }, [])

    return question
}
