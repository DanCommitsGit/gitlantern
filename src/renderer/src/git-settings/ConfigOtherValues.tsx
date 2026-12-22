import type { GitConfigEntry } from '../../../shared/git-config'
import { maskedConfigValue } from '../../../shared/git-config-keys'
import { TextTooltip } from '../components/TextTooltip'
import { isOverridden, type ConfigKey } from './config-model'
import { sourceText, valueText } from './config-text'
import { useGitConfigActions } from './git-config-context'

/** The settings of a key from files other than the tab's file. A setting that a later file overrides is struck through. */
export function ConfigOtherValues({
    configKey,
    entries,
    choiceLabelOf
}: {
    configKey: ConfigKey
    entries: GitConfigEntry[]
    /** The name of the choice a value stands for. A value that isn't one of the choices is shown as it is written. */
    choiceLabelOf?: (entry: GitConfigEntry) => string | undefined
}): React.JSX.Element | null {
    const { showSource } = useGitConfigActions()
    if (entries.length === 0) return null
    return (
        <ul className="flex flex-col gap-0.5 text-small text-ink-2">
            {entries.map((entry, index) => {
                const sourceScope = entry.scope
                const choiceLabel = choiceLabelOf?.(entry)
                return (
                    <li key={index} className="flex items-baseline gap-2">
                        <span
                            className={`min-w-0 flex-1 data-[overridden]:line-through ${
                                choiceLabel === undefined
                                    ? 'font-mono text-code break-all'
                                    : 'wrap-break-word'
                            }`}
                            data-overridden={isOverridden(configKey, entry) ? '' : undefined}
                        >
                            {choiceLabel ?? valueText(maskedConfigValue(entry.name, entry.value))}
                        </span>
                        {sourceScope === 'command' || sourceScope === 'included-git' ? (
                            <span className="flex-none">{sourceText(entry)}</span>
                        ) : (
                            <TextTooltip text={entry.file ?? ''}>
                                <button
                                    className="flex-none cursor-pointer underline underline-offset-2 hover:text-ink"
                                    type="button"
                                    onClick={() => showSource(sourceScope, configKey.normalizedName)}
                                >
                                    {sourceText(entry)}
                                </button>
                            </TextTooltip>
                        )}
                    </li>
                )
            })}
        </ul>
    )
}
