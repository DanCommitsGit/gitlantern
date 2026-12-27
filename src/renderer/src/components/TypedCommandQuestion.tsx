import { useEffect, useId, useRef } from 'react'
import { TRUST_DESCRIPTION, TRUST_TITLE } from '../trust-question'
import type { RunPhase } from '../typed-command/use-run-typed-command'
import { ProgramList } from './ProgramList'

interface TypedCommandQuestionProps {
    phase: Extract<RunPhase, { kind: 'question' | 'untrusted' }>
    onCancel(): void
    onConfirm(): void
}

/** The question asked in the box before a typed command runs, in place of the rows. */
export function TypedCommandQuestion({
    phase,
    onCancel,
    onConfirm
}: TypedCommandQuestionProps): React.JSX.Element {
    const titleId = useId()
    const detailId = useId()
    const reasonId = useId()
    const cancelButton = useRef<HTMLButtonElement>(null)
    // Also when a second question replaces the first.
    useEffect(() => cancelButton.current?.focus(), [phase])
    const isTrust = phase.kind === 'untrusted'
    const reason = isTrust ? undefined : phase.question.reason

    return (
        <div
            className="flex min-h-0 flex-col gap-2.5 overflow-auto px-2 py-1.5"
            role="group"
            aria-labelledby={titleId}
            aria-describedby={reason ? `${detailId} ${reasonId}` : detailId}
        >
            <p id={titleId} className="text-head wrap-anywhere">
                {isTrust ? TRUST_TITLE : phase.question.title}
            </p>
            {isTrust && <p className="font-mono text-small wrap-anywhere text-ink-2">{phase.folder}</p>}
            <p id={detailId} className="wrap-anywhere">
                {isTrust ? TRUST_DESCRIPTION : phase.question.detail}
            </p>
            {reason && (
                <p
                    id={reasonId}
                    className="rounded-md bg-sunken px-2.5 py-2 font-mono text-small wrap-anywhere whitespace-pre-wrap text-ink-2"
                >
                    {reason}
                </p>
            )}
            {isTrust && <ProgramList programs={phase.programs} />}
            <div className="flex items-center justify-end gap-2">
                <button ref={cancelButton} className="button" type="button" onClick={onCancel}>
                    Cancel
                </button>
                <button
                    className={isTrust ? 'button button-primary' : 'button button-danger'}
                    type="button"
                    onClick={onConfirm}
                >
                    {isTrust ? 'Trust and run' : phase.question.confirmLabel}
                </button>
            </div>
        </div>
    )
}
