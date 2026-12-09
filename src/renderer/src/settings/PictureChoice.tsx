import { useId, type ComponentType } from 'react'
import { HighlightedText } from '../search/SearchHighlight'
import { SETTING_TEXT, type ChoiceSettingKey } from './setting-text'
import { useSettings } from './settings-context'

interface PictureChoiceProps {
    settingKey: ChoiceSettingKey
    pictures: Record<string, ComponentType>
    labelId: string
}

export function PictureChoice({ settingKey, pictures, labelId }: PictureChoiceProps): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    const name = useId()

    return (
        <div className="grid grid-cols-3 gap-2.5" role="radiogroup" aria-labelledby={labelId}>
            {SETTING_TEXT[settingKey].choices.map((choice) => {
                const Picture = pictures[choice.value]
                return (
                    <label key={choice.value} className="setting-picture">
                        <input
                            className="sr-only"
                            type="radio"
                            name={name}
                            checked={settings[settingKey] === choice.value}
                            onChange={() => saveSetting(settingKey, choice.value as never)}
                        />
                        <Picture />
                        <HighlightedText text={choice.label} />
                    </label>
                )
            })}
        </div>
    )
}
