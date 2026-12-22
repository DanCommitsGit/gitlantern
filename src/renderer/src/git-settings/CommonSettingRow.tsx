import { useId } from 'react'
import type { CommonSetting } from './common-settings'
import type { ConfigKey } from './config-model'
import { configRowId } from './config-text'
import { ConfigKeyValues } from './ConfigKeyValues'
import { SettingName } from './SettingName'

/** A setting of the Common page: its plain name and key, with the controls for its value. */
export function CommonSettingRow({
    setting,
    configKey
}: {
    setting: CommonSetting
    configKey: ConfigKey
}): React.JSX.Element {
    const labelId = useId()
    const { choices } = setting
    return (
        <div className="setting-row" id={configRowId(configKey.normalizedName)}>
            <div className="flex items-start gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                    <SettingName
                        keyName={setting.key}
                        documentedName={configKey.documentedName}
                        nameId={labelId}
                    />
                    {setting.description !== undefined && (
                        <p className="text-small text-ink-2">{setting.description}</p>
                    )}
                </div>
                <ConfigKeyValues
                    configKey={configKey}
                    choice={choices && { setting: { ...setting, choices }, labelId }}
                />
            </div>
        </div>
    )
}
