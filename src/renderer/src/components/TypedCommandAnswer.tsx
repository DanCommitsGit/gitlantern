import { useState, type FormEvent, type Ref } from 'react'
import type { TypedCommandState } from '../../../shared/typed-command/typed-command-state'
import { errorMessage } from '../error-message'
import { raiseNotification } from '../notifications/raise-notification'

function report(error: unknown): void {
    raiseNotification('error', errorMessage(error))
}

/** Under the output of a running command: the field for answering git, and Stop command. */
export function TypedCommandAnswer({
    command,
    inputRef,
    onStop
}: {
    command: TypedCommandState
    inputRef: Ref<HTMLInputElement>
    onStop(): void
}): React.JSX.Element {
    const [answer, setAnswer] = useState('')
    const { id, waitsFor } = command

    function send(event: FormEvent): void {
        event.preventDefault()
        window.api.answerTypedCommand(id, answer).catch(report)
        setAnswer('')
    }

    return (
        <form className="flex items-center gap-2 px-1 pt-1 pb-0.5" onSubmit={send}>
            {waitsFor !== null && (
                <input
                    ref={inputRef}
                    className="input min-w-0 flex-1 font-mono"
                    aria-label="Answer git"
                    placeholder="Answer git"
                    value={answer}
                    spellCheck={false}
                    onChange={(event) => setAnswer(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && event.nativeEvent.isComposing) event.preventDefault()
                    }}
                />
            )}
            {waitsFor === 'input' && (
                <button
                    className="button flex-none"
                    type="button"
                    onClick={() => window.api.endTypedCommandInput(id).catch(report)}
                >
                    End input
                </button>
            )}
            <button className="button ml-auto flex-none" type="button" onClick={onStop}>
                Stop command
            </button>
        </form>
    )
}
