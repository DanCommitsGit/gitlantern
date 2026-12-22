import { Dropdown } from './Dropdown'
import { SETTING_TEXT, type ChoiceSettingKey } from './setting-text'
import { useSettings } from './settings-context'

interface SelectChoiceProps {
    settingKey: ChoiceSettingKey
    labelId: string
    /** Called with the picked value instead of saving it to the setting. */
    onChoose?: (value: string) => void
}

export function SelectChoice({ settingKey, labelId, onChoose }: SelectChoiceProps): React.JSX.Element {
    const { settings, saveSetting } = useSettings()

    function choose(value: string): void {
        if (onChoose === undefined) saveSetting(settingKey, value as never)
        else onChoose(value)
    }

    return (
        <Dropdown
            choices={SETTING_TEXT[settingKey].choices}
            value={settings[settingKey]}
            labelId={labelId}
            onChoose={choose}
        />
    )
}
