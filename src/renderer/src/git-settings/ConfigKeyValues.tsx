import { useState } from 'react'
import { matchingChoice, type ChoiceSetting } from './common-setting-values'
import { entriesInScope, entriesToList, isMultiValuedIn, type ConfigKey } from './config-model'
import { ConfigChoiceSelect } from './ConfigChoiceSelect'
import { ConfigError } from './ConfigError'
import { ConfigNewValueField } from './ConfigNewValueField'
import { ConfigOtherValues } from './ConfigOtherValues'
import { ConfigValueEditor } from './ConfigValueEditor'
import { useGitConfigActions } from './git-config-context'

interface ConfigKeyValuesProps {
    configKey: ConfigKey
    /** Makes the value a dropdown, unless the key takes several values or the tab's file already has several. */
    choice?: { setting: ChoiceSetting; labelId: string }
}

/** The controls for a key's values in the tab's file, with the values other files give it. */
export function ConfigKeyValues({ configKey, choice }: ConfigKeyValuesProps): React.JSX.Element {
    const { scope, isReadOnly, isPending, write, isChanged, revert } = useGitConfigActions()
    const [isAdding, setIsAdding] = useState(false)
    const [error, setError] = useState<string | null>(null)
    const ownEntries = entriesInScope(configKey, scope)
    const listedEntries = entriesToList(configKey, scope)
    const isMultiValued = isMultiValuedIn(configKey, scope)

    function addValue(value: string): Promise<string | null> {
        return write({
            target: { kind: scope },
            name: configKey.name,
            operation: isMultiValued ? { kind: 'add', value } : { kind: 'set', value }
        }).then((message) => {
            if (message === null) setIsAdding(false)
            return message
        })
    }

    const otherValues = (
        <ConfigOtherValues
            configKey={configKey}
            entries={listedEntries}
            choiceLabelOf={choice && ((entry) => matchingChoice(choice.setting, entry)?.label)}
        />
    )
    if (isReadOnly) {
        return (
            <div className="flex w-72 flex-none flex-col gap-2">
                {listedEntries.length === 0 ? <p className="text-ink-2">Not set</p> : otherValues}
            </div>
        )
    }

    return (
        <div className="flex w-72 flex-none flex-col gap-2">
            {choice !== undefined && !isMultiValued ? (
                <ConfigChoiceSelect
                    configKey={configKey}
                    setting={choice.setting}
                    labelId={choice.labelId}
                    entry={ownEntries[0]}
                />
            ) : (
                <>
                    {ownEntries.map((entry, index) => (
                        <ConfigValueEditor
                            key={`${entry.file}:${index}`}
                            configKey={configKey}
                            entry={entry}
                            isMultiValued={isMultiValued}
                        />
                    ))}
                    {ownEntries.length === 0 && !isMultiValued && (
                        <ConfigNewValueField
                            name={configKey.normalizedName}
                            label={`Value of ${configKey.name}`}
                            placeholder="Not set"
                            isPending={isPending(configKey.normalizedName)}
                            onCommit={addValue}
                        />
                    )}
                    {ownEntries.length === 0 && isMultiValued && !isAdding && (
                        <p className="text-ink-2">Not set</p>
                    )}
                    {isMultiValued &&
                        (isAdding ? (
                            <ConfigNewValueField
                                name={configKey.normalizedName}
                                label={`New value of ${configKey.name}`}
                                placeholder="New value"
                                autoFocus
                                onCommit={addValue}
                                onCancel={() => setIsAdding(false)}
                            />
                        ) : (
                            <button className="button w-fit" type="button" onClick={() => setIsAdding(true)}>
                                Add value
                            </button>
                        ))}
                </>
            )}
            {otherValues}
            {isChanged(configKey.normalizedName) && (
                <button
                    className="button w-fit"
                    type="button"
                    onClick={() => void revert(configKey.normalizedName).then(setError)}
                >
                    Revert
                </button>
            )}
            <ConfigError message={error} />
        </div>
    )
}
