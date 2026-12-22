import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { GitConfigEntry } from '../../../shared/git-config'
import { hasHiddenCredentials, maskedConfigValue } from '../../../shared/git-config-keys'
import { isProgramSetting } from '../../../shared/program-settings'
import { TextTooltip } from '../components/TextTooltip'
import { targetOf, type ConfigKey } from './config-model'
import { ConfigError } from './ConfigError'
import { useGitConfigActions } from './git-config-context'
import { IncludedFileSource } from './IncludedFileSource'
import { ProgramWarning } from './ProgramWarning'
import { RemoveValueDialog } from './RemoveValueDialog'

interface ConfigValueEditorProps {
    configKey: ConfigKey
    /** A setting in the file the tab shows, or in a file that file includes. */
    entry: GitConfigEntry
    /** True when the tab's file holds several values of the key. */
    isMultiValued: boolean
}

/** One value of a key in the tab's file, as a field that saves when Enter is pressed or the field loses focus. */
export function ConfigValueEditor({
    configKey,
    entry,
    isMultiValued
}: ConfigValueEditorProps): React.JSX.Element {
    const { scope, write, isPending, needsAdministrator } = useGitConfigActions()
    const hasSecret = hasHiddenCredentials(entry.name, entry.value)
    const [draft, setDraft] = useState(hasSecret ? '' : entry.value)
    const [shownValue, setShownValue] = useState(entry.value)
    const [error, setError] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const [isRemoving, setIsRemoving] = useState(false)
    const isEdited = hasSecret ? draft !== '' : draft !== entry.value
    const target = targetOf(scope, entry)
    const isKeyPending = isPending(configKey.normalizedName)

    // The value changed outside this field, such as by Revert.
    if (entry.value !== shownValue) {
        setShownValue(entry.value)
        setDraft(hasSecret ? '' : entry.value)
    }

    async function save(): Promise<void> {
        if (!isEdited || isSaving) return
        setIsSaving(true)
        const message = await write({
            target,
            name: configKey.name,
            operation: isMultiValued
                ? { kind: 'replace', previousValue: entry.value, value: draft }
                : { kind: 'set', value: draft }
        })
        setIsSaving(false)
        setError(message)
        if (message === null && hasSecret) setDraft('')
    }

    async function remove(): Promise<void> {
        setIsRemoving(false)
        const message = await write({
            target,
            name: configKey.name,
            operation: isMultiValued ? { kind: 'remove-value', value: entry.value } : { kind: 'unset' }
        })
        setError(message)
    }

    return (
        <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
                <input
                    className={`input min-w-0 flex-1 font-mono text-code ${
                        isKeyPending ? 'pending-field' : ''
                    }`}
                    aria-label={`Value of ${configKey.name}`}
                    placeholder={hasSecret ? (isKeyPending ? 'Changed' : 'Unchanged') : undefined}
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onBlur={() => void save()}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter') void save()
                        if (event.key === 'Escape') {
                            event.stopPropagation()
                            setDraft(hasSecret ? '' : entry.value)
                            setError(null)
                        }
                    }}
                />
                <TextTooltip text={`Remove ${configKey.name}`}>
                    <button
                        className="button button-quiet button-icon flex-none"
                        type="button"
                        aria-label={`Remove ${configKey.name}`}
                        // A change that waits for Save removes nothing yet, so it isn't confirmed.
                        onClick={() => (needsAdministrator(target) ? void remove() : setIsRemoving(true))}
                    >
                        <Trash2 className="size-4 flex-none" />
                    </button>
                </TextTooltip>
            </div>
            {isEdited && isProgramSetting(entry.name, draft) && <ProgramWarning />}
            <IncludedFileSource entry={entry} />
            <ConfigError message={error} />
            {isRemoving && (
                <RemoveValueDialog
                    name={configKey.name}
                    value={maskedConfigValue(entry.name, entry.value)}
                    file={entry.file}
                    onRemove={() => void remove()}
                    onCancel={() => setIsRemoving(false)}
                />
            )}
        </div>
    )
}
