import { Switch } from '@base-ui/react/switch'
import type { SwitchSettingKey } from './setting-text'
import { useSettings } from './settings-context'

interface SettingSwitchProps {
    settingKey: SwitchSettingKey
    labelId: string
    descriptionId?: string
}

export function SettingSwitch({ settingKey, labelId, descriptionId }: SettingSwitchProps): React.JSX.Element {
    const { settings, saveSetting } = useSettings()

    return (
        <Switch.Root
            className="setting-switch"
            checked={settings[settingKey]}
            onCheckedChange={(checked) => saveSetting(settingKey, checked)}
            aria-labelledby={labelId}
            aria-describedby={descriptionId}
        >
            <Switch.Thumb className="setting-switch-thumb" />
        </Switch.Root>
    )
}
