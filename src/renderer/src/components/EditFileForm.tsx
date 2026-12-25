import { AlertDialog } from '@base-ui/react/alert-dialog'
import { useId, useRef, useState, type FormEvent } from 'react'
import type { GitQuestion } from '../../../shared/git-questions'
import { gitQuestionText } from '../git-question-text'
import { isSubmitShortcut } from '../submit-shortcut'
import { focusAfterQuestion, useCancellableAnswer } from '../use-cancellable-answer'
import { ConfirmDiscardDialog } from './ConfirmDiscardDialog'
import { DimWindowControls } from './DimWindowControls'

/** The file git wants edited, as git's editor. */
export function EditFileForm({
    question
}: {
    question: Extract<GitQuestion, { kind: 'edit-file' }>
}): React.JSX.Element {
    const [text, setText] = useState(question.text)
    const [isAskingToDiscard, setIsAskingToDiscard] = useState(false)
    const textField = useRef<HTMLTextAreaElement>(null)
    const noteId = useId()
    const answer = useCancellableAnswer(question.id, () => {
        if (isAskingToDiscard) setIsAskingToDiscard(false)
        else cancel()
    })
    const { title, submitLabel } = gitQuestionText(question)
    const { commentPrefix } = question
    const hasDroppedLine =
        commentPrefix !== null && text.split('\n').some((line) => line.startsWith(commentPrefix))

    function cancel(): void {
        if (text === question.text) answer(null)
        else setIsAskingToDiscard(true)
    }

    function submit(event?: FormEvent): void {
        event?.preventDefault()
        answer({ username: '', secret: '', text })
    }

    function focusAtStart(): HTMLElement | null {
        textField.current?.setSelectionRange(0, 0)
        return textField.current
    }

    return (
        <AlertDialog.Root open onOpenChange={(open) => !open && cancel()}>
            <AlertDialog.Portal>
                <DimWindowControls />
                <AlertDialog.Backdrop className="dialog-backdrop" />
                <AlertDialog.Popup
                    className="dialog"
                    data-git-question
                    initialFocus={focusAtStart}
                    finalFocus={focusAfterQuestion}
                >
                    <form className="flex flex-col gap-3.5" onSubmit={submit}>
                        <AlertDialog.Title className="text-title wrap-anywhere">{title}</AlertDialog.Title>
                        <textarea
                            ref={textField}
                            className="input block h-[50vh] resize-none font-mono text-code"
                            aria-label={title}
                            aria-describedby={hasDroppedLine ? noteId : undefined}
                            value={text}
                            spellCheck={false}
                            onChange={(event) => setText(event.target.value)}
                            onKeyDown={(event) => {
                                if (isSubmitShortcut(event)) submit(event)
                            }}
                        />
                        {hasDroppedLine && (
                            <p id={noteId} className="text-small text-ink-2">
                                git leaves out lines that start with {commentPrefix}
                            </p>
                        )}
                        <div className="flex items-center justify-end gap-2">
                            <AlertDialog.Close className="button">Cancel</AlertDialog.Close>
                            <button className="button button-primary" type="submit">
                                {submitLabel}
                            </button>
                        </div>
                    </form>
                    {isAskingToDiscard && (
                        <ConfirmDiscardDialog
                            title="Discard your changes?"
                            onDiscard={() => answer(null)}
                            onKeepEditing={() => setIsAskingToDiscard(false)}
                        >
                            {/* git goes on to the next hunk. */}
                            {question.purpose !== 'hunk' && 'git stops, because nothing was saved.'}
                        </ConfirmDiscardDialog>
                    )}
                </AlertDialog.Popup>
            </AlertDialog.Portal>
        </AlertDialog.Root>
    )
}
