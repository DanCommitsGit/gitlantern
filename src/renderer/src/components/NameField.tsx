import { useId } from 'react'

interface NameFieldProps {
    value: string
    // What is wrong with the name, shown under the field, or null when nothing is.
    problem: string | null
    // Selects the current name when the field gets focus, so typing replaces it.
    selectsOnFocus?: boolean
    onChange(value: string): void
}

/** A dialog's Name field, with the problem with the name shown under it. */
export function NameField({
    value,
    problem,
    selectsOnFocus = false,
    onChange
}: NameFieldProps): React.JSX.Element {
    const fieldId = useId()
    return (
        <div className="flex flex-col gap-1">
            <label className="text-label text-ink-2" htmlFor={fieldId}>
                Name
            </label>
            <input
                className="input font-mono"
                id={fieldId}
                value={value}
                autoFocus
                aria-invalid={problem !== null}
                aria-describedby={`${fieldId}-problem`}
                onFocus={selectsOnFocus ? (event) => event.target.select() : undefined}
                onChange={(event) => onChange(event.target.value)}
            />
            <span id={`${fieldId}-problem`} className="text-small text-danger" aria-live="polite">
                {problem}
            </span>
        </div>
    )
}
