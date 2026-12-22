import { useState, type FormEvent } from 'react'
import {
    fillPlaceholders,
    isMultiValuedKey,
    normalizeConfigKey,
    placeholderLabel,
    placeholdersOf
} from '../../../shared/git-config-keys'
import { isProgramSetting } from '../../../shared/program-settings'
import { CommandLineOnlyLabel } from './CommandLineOnlyLabel'
import { ConfigError } from './ConfigError'
import { useGitConfigActions } from './git-config-context'
import { ProgramWarning } from './ProgramWarning'
import { SettingName } from './SettingName'
import type { ConfigEffect } from '../../../shared/git-config'

interface ConfigInstanceAdderProps {
    /** The key with a placeholder, such as `remote.<name>.url`. */
    documentedName: string
    effect: ConfigEffect
}

/** A row that asks for the name that fills each placeholder of a key, then the value, and adds that key to the tab's file. */
export function ConfigInstanceAdder({ documentedName, effect }: ConfigInstanceAdderProps): React.JSX.Element {
    const { scope, write } = useGitConfigActions()
    const placeholders = placeholdersOf(documentedName)
    const [names, setNames] = useState<string[]>(placeholders.map(() => ''))
    const [value, setValue] = useState('')
    const [error, setError] = useState<string | null>(null)
    const [isSaving, setIsSaving] = useState(false)
    const name = fillPlaceholders(documentedName, names)
    const isComplete = names.every((part) => part !== '') && value !== ''

    async function add(event: FormEvent): Promise<void> {
        event.preventDefault()
        if (!isComplete || isSaving) return
        setIsSaving(true)
        const message = await write({
            target: { kind: scope },
            name,
            operation: isMultiValuedKey(name) ? { kind: 'add', value } : { kind: 'set', value }
        })
        setIsSaving(false)
        setError(message)
        if (message === null) {
            setNames(placeholders.map(() => ''))
            setValue('')
        }
    }

    return (
        <form className="setting-row" onSubmit={(event) => void add(event)}>
            <div className="flex items-start gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <SettingName keyName={documentedName} documentedName={documentedName} />
                    {effect === 'command-line-only' && <CommandLineOnlyLabel />}
                </div>
                <div className="flex w-72 flex-none flex-col gap-2">
                    {placeholders.map((placeholder, index) => (
                        <input
                            key={index}
                            className="input font-mono text-code"
                            aria-label={`Name of the ${placeholderLabel(placeholder)}`}
                            placeholder={placeholderLabel(placeholder)}
                            value={names[index]}
                            onChange={(event) =>
                                setNames(
                                    names.map((part, partIndex) =>
                                        partIndex === index ? event.target.value : part
                                    )
                                )
                            }
                        />
                    ))}
                    <input
                        className="input font-mono text-code"
                        aria-label={`Value of ${documentedName}`}
                        placeholder="Value"
                        value={value}
                        onChange={(event) => setValue(event.target.value)}
                    />
                    {isComplete && isProgramSetting(normalizeConfigKey(name), value) && <ProgramWarning />}
                    <button className="button w-fit" type="submit" disabled={!isComplete || isSaving}>
                        Add
                    </button>
                    <ConfigError message={error} />
                </div>
            </div>
        </form>
    )
}
