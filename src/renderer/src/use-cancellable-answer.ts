import { useEffect, useEffectEvent } from 'react'
import type { GitQuestionAnswer } from '../../shared/git-questions'
import { errorMessage } from './error-message'
import { raiseNotification } from './notifications/raise-notification'

/** Answers the question with this id. Escape cancels it, or calls `onEscape` when given. */
export function useCancellableAnswer(
    questionId: number,
    onEscape?: () => void
): (given: GitQuestionAnswer | null) => void {
    function answer(given: GitQuestionAnswer | null): void {
        window.api
            .answerGitQuestion(questionId, given)
            .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    }

    // A dialog under this one, such as Clone, would also act on Escape.
    const cancelOnEscape = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.isComposing) return
        event.stopImmediatePropagation()
        if (onEscape) onEscape()
        else answer(null)
    })
    useEffect(() => {
        window.addEventListener('keydown', cancelOnEscape, true)
        return () => window.removeEventListener('keydown', cancelOnEscape, true)
    }, [])

    return answer
}

/** The focus before a question's dialog can be behind a dialog that is still open, such as a Clone button. */
export function focusAfterQuestion(): HTMLElement | boolean {
    // The next question focuses its own field.
    if (document.querySelector('[data-git-question]:not([data-closed])') !== null) return false
    return document.querySelector<HTMLElement>('[role="alertdialog"], [role="dialog"]') ?? true
}
