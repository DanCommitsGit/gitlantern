import { useRef, type KeyboardEvent, type Ref } from 'react'
import type { CommitMessage } from '../../../shared/commit-message'
import { isPlainEnter } from '../submit-shortcut'

interface CommitMessageFieldsProps {
    // Starts the ids of the two fields.
    idPrefix: string
    message: CommitMessage
    disabled?: boolean
    summaryRef?: Ref<HTMLTextAreaElement>
    onChange(message: CommitMessage): void
}

/** The Summary and Description of a commit being rewritten. Enter in Summary moves to Description. */
export function CommitMessageFields({
    idPrefix,
    message,
    disabled,
    summaryRef,
    onChange
}: CommitMessageFieldsProps): React.JSX.Element {
    const descriptionField = useRef<HTMLTextAreaElement>(null)

    function moveToDescriptionOnEnter(event: KeyboardEvent): void {
        if (!isPlainEnter(event)) return
        event.preventDefault()
        descriptionField.current?.focus()
    }

    return (
        <>
            <div className="flex flex-none flex-col gap-1">
                <label className="text-label text-ink-2" htmlFor={`${idPrefix}-summary`}>
                    Summary
                </label>
                <textarea
                    ref={summaryRef}
                    className="input block field-sizing-content max-h-[calc(3lh+10px)] resize-none"
                    id={`${idPrefix}-summary`}
                    rows={1}
                    disabled={disabled}
                    value={message.summary}
                    onChange={(event) => onChange({ ...message, summary: event.target.value })}
                    onKeyDown={moveToDescriptionOnEnter}
                />
            </div>
            <div className="flex flex-none flex-col gap-1">
                <label className="text-label text-ink-2" htmlFor={`${idPrefix}-description`}>
                    Description
                </label>
                <textarea
                    ref={descriptionField}
                    className="input block field-sizing-content max-h-[calc(10lh+10px)] min-h-[calc(3lh+10px)] resize-none"
                    id={`${idPrefix}-description`}
                    disabled={disabled}
                    value={message.description}
                    onChange={(event) => onChange({ ...message, description: event.target.value })}
                />
            </div>
        </>
    )
}
