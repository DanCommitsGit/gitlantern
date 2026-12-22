import { useState } from 'react'
import { hasHiddenCredentials } from '../../../shared/git-config-keys'
import { isProgramSetting } from '../../../shared/program-settings'
import { ConfigError } from './ConfigError'
import { ProgramWarning } from './ProgramWarning'

interface ConfigNewValueFieldProps {
    /** The key the value is for, as git prints it. */
    name: string
    label: string
    placeholder: string
    autoFocus?: boolean
    /** Highlights the field while the key has an unsaved change. */
    isPending?: boolean
    /** Saves the value. Resolves to the message to show when it can't be saved, or null when it was. */
    onCommit(value: string): Promise<string | null>
    /** Called when Escape is pressed with nothing typed to put back. */
    onCancel?(): void
}

/** A field that saves a value for a key that doesn't have one yet when Enter is pressed or the field loses focus. */
export function ConfigNewValueField({
    name,
    label,
    placeholder,
    autoFocus,
    isPending,
    onCommit,
    onCancel
}: ConfigNewValueFieldProps): React.JSX.Element {
    const [draft, setDraft] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)

    async function save(): Promise<void> {
        if (draft === '' || isSaving) return
        setIsSaving(true)
        const message = await onCommit(draft)
        setIsSaving(false)
        setError(message)
        if (message === null) setDraft('')
    }

    return (
        <div className="flex flex-col gap-1">
            <input
                className={`input font-mono text-code ${isPending ? 'pending-field' : ''}`}
                aria-label={label}
                placeholder={placeholder}
                value={draft}
                autoFocus={autoFocus}
                type={hasHiddenCredentials(name, 'x') ? 'password' : 'text'}
                onChange={(event) => setDraft(event.target.value)}
                onBlur={() => void save()}
                onKeyDown={(event) => {
                    if (event.key === 'Enter') void save()
                    if (event.key === 'Escape') {
                        event.stopPropagation()
                        setDraft('')
                        setError(null)
                        onCancel?.()
                    }
                }}
            />
            {draft !== '' && isProgramSetting(name, draft) && <ProgramWarning />}
            <ConfigError message={error} />
        </div>
    )
}
