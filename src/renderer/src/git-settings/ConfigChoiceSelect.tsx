import { useState } from 'react'
import type { GitConfigEntry } from '../../../shared/git-config'
import { maskedConfigValue } from '../../../shared/git-config-keys'
import { Dropdown } from '../settings/Dropdown'
import { matchingChoice, type ChoiceSetting } from './common-setting-values'
import { targetOf, type ConfigKey } from './config-model'
import { valueText } from './config-text'
import { ConfigError } from './ConfigError'
import { useGitConfigActions } from './git-config-context'
import { IncludedFileSource } from './IncludedFileSource'

// A config value can't contain NUL, so neither of these can be mistaken for one.
const NOT_SET = '\0not-set'
const AS_WRITTEN = '\0as-written'

interface ConfigChoiceSelectProps {
    configKey: ConfigKey
    setting: ChoiceSetting
    /** The key's value in the tab's file or one of its include files. */
    entry: GitConfigEntry | undefined
    labelId: string
}

/** A dropdown that writes the picked value. "Not set" removes the value. */
export function ConfigChoiceSelect({
    configKey,
    setting,
    entry,
    labelId
}: ConfigChoiceSelectProps): React.JSX.Element {
    const { scope, write, isPending } = useGitConfigActions()
    const [error, setError] = useState<string | null>(null)
    // The choice being written, shown until the settings have been read again.
    const [savingValue, setSavingValue] = useState<string | null>(null)
    const matched = entry === undefined ? null : matchingChoice(setting, entry)
    const storedValue = entry === undefined ? NOT_SET : (matched?.value ?? AS_WRITTEN)
    const value = savingValue ?? storedValue
    const choices = [
        { value: NOT_SET, label: 'Not set' },
        ...setting.choices,
        ...(entry !== undefined && matched === null
            ? [{ value: AS_WRITTEN, label: valueText(maskedConfigValue(entry.name, entry.value)) }]
            : [])
    ]

    function choose(picked: string): void {
        if (savingValue !== null || picked === value || picked === AS_WRITTEN) return
        setSavingValue(picked)
        void write({
            target: targetOf(scope, entry),
            name: configKey.name,
            operation: picked === NOT_SET ? { kind: 'unset' } : { kind: 'set', value: picked }
        }).then((message) => {
            setSavingValue(null)
            setError(message)
        })
    }

    return (
        <div className="flex flex-col gap-1">
            <Dropdown
                className={isPending(configKey.normalizedName) ? 'pending-field' : ''}
                choices={choices}
                value={value}
                labelId={labelId}
                onChoose={choose}
            />
            {entry !== undefined && <IncludedFileSource entry={entry} />}
            <ConfigError message={error} />
        </div>
    )
}
