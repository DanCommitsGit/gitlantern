import { HighlightedText } from '../search/SearchHighlight'
import { SETTING_TEXT, type ChoiceSettingKey } from './setting-text'
import { useSettings } from './settings-context'

export function SegmentedChoice({
    settingKey,
    labelId
}: {
    settingKey: ChoiceSettingKey
    labelId: string
}): React.JSX.Element {
    const { settings, saveSetting } = useSettings()

    return (
        <div className="segmented" role="group" aria-labelledby={labelId}>
            {SETTING_TEXT[settingKey].choices.map((choice) => (
                <button
                    key={choice.value}
                    type="button"
                    aria-pressed={settings[settingKey] === choice.value}
                    onClick={() => saveSetting(settingKey, choice.value as never)}
                >
                    <HighlightedText text={choice.label} />
                </button>
            ))}
        </div>
    )
}
