import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useEffect, useEffectEvent, useId, useRef, useState, type FormEvent } from 'react'
import type { GitQuestion, GitQuestionAnswer } from '../../../shared/git-questions'
import { errorMessage } from '../error-message'
import { gitQuestionText, isGitHubSignIn, retryTextOf } from '../git-question-text'
import { raiseNotification } from '../notifications/raise-notification'
import { useGitQuestion } from '../use-git-question'
import { DimWindowControls } from './DimWindowControls'
import { GitQuestionBody } from './GitQuestionBody'

/** Asks the user what git or ssh is asking, above any other dialog. */
export function GitQuestionDialog(): React.JSX.Element | null {
    const question = useGitQuestion()
    // The key gives each question empty fields.
    return question && <GitQuestionForm key={question.id} question={question} />
}

function GitQuestionForm({ question }: { question: GitQuestion }): React.JSX.Element {
    const knownUsername = question.kind === 'sign-in' ? question.username : null
    const [username, setUsername] = useState(knownUsername ?? '')
    const [secret, setSecret] = useState('')
    const usernameId = useId()
    const secretId = useId()
    const usernameField = useRef<HTMLInputElement>(null)
    const secretField = useRef<HTMLInputElement>(null)
    const submitButton = useRef<HTMLButtonElement>(null)
    const cancelButton = useRef<HTMLButtonElement>(null)
    const retryText = retryTextOf(question)
    const { title, submitLabel, secretLabel } = gitQuestionText(question)
    const isSignIn = question.kind === 'sign-in'
    const canSubmit =
        (!isSignIn || username !== '') && (secretLabel === null || question.kind === 'other' || secret !== '')

    function answer(given: GitQuestionAnswer | null): void {
        window.api
            .answerGitQuestion(question.id, given)
            .catch((error: unknown) => raiseNotification('error', errorMessage(error)))
    }

    // A dialog under this one, such as Clone, would also act on Escape.
    const cancelOnEscape = useEffectEvent((event: KeyboardEvent) => {
        if (event.key !== 'Escape' || event.isComposing) return
        event.stopImmediatePropagation()
        answer(null)
    })
    useEffect(() => {
        window.addEventListener('keydown', cancelOnEscape, true)
        return () => window.removeEventListener('keydown', cancelOnEscape, true)
    }, [])

    function submit(event: FormEvent): void {
        event.preventDefault()
        if (canSubmit) answer({ username: isSignIn ? username : '', secret })
    }

    // The first empty field, or else the button Enter should press.
    function firstFocus(): HTMLElement | null {
        if (isSignIn && knownUsername === null) return usernameField.current
        return secretField.current ?? submitButton.current ?? cancelButton.current
    }

    // The focus before this dialog can be behind a dialog that is still open, such as a Clone button.
    function finalFocus(): HTMLElement | boolean {
        // The next question focuses its own field.
        if (document.querySelector('[data-git-question]:not([data-closed])') !== null) return false
        return document.querySelector<HTMLElement>('[role="alertdialog"], [role="dialog"]') ?? true
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && answer(null)}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup
                    className="dialog"
                    data-git-question
                    initialFocus={firstFocus}
                    finalFocus={finalFocus}
                >
                    <form className="flex flex-col gap-3.5" onSubmit={submit}>
                        <AlertDialog.Title className="text-title wrap-anywhere">{title}</AlertDialog.Title>
                        <GitQuestionBody question={question} />
                        {retryText !== null && (
                            <p className="text-small text-danger" role="alert">
                                {retryText}
                            </p>
                        )}
                        {isSignIn && (
                            <div className="flex flex-col gap-1">
                                <label className="text-label text-ink-2" htmlFor={usernameId}>
                                    Username
                                </label>
                                <input
                                    ref={usernameField}
                                    className="input"
                                    id={usernameId}
                                    value={username}
                                    // git uses the username in the remote's URL, whatever is typed here.
                                    readOnly={knownUsername !== null}
                                    spellCheck={false}
                                    onChange={(event) => setUsername(event.target.value)}
                                />
                            </div>
                        )}
                        {secretLabel !== null && (
                            <div className="flex flex-col gap-1">
                                <label className="text-label text-ink-2" htmlFor={secretId}>
                                    {secretLabel}
                                </label>
                                <input
                                    ref={secretField}
                                    className="input"
                                    id={secretId}
                                    type="password"
                                    value={secret}
                                    onChange={(event) => setSecret(event.target.value)}
                                />
                                {isGitHubSignIn(question) && (
                                    <p className="text-small text-ink-2">
                                        GitHub needs a personal access token here instead of your password.
                                    </p>
                                )}
                            </div>
                        )}
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close ref={cancelButton} className="button">
                                Cancel
                            </AlertDialog.Close>
                            {submitLabel !== null && (
                                <button
                                    ref={submitButton}
                                    className="button button-primary"
                                    type="submit"
                                    disabled={!canSubmit}
                                >
                                    {submitLabel}
                                </button>
                            )}
                        </div>
                    </form>
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
