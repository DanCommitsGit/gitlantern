import { ChoiceSetting } from './ChoiceSetting'
import { SETTING_TEXT } from './setting-text'
import { useSettings } from './settings-context'

export function PullAndFetchSettings(): React.JSX.Element {
    const { settings, saveSetting } = useSettings()

    return (
        <div className="flex flex-col gap-3">
            <ChoiceSetting settingKey="pullBehavior" />
            <ChoiceSetting settingKey="autoFetchInterval">
                {settings.autoFetchInterval !== 'never' && (
                    <label className="setting-check mt-2.5">
                        <input
                            type="checkbox"
                            checked={settings.autoFetchOnlyWhenFocused}
                            onChange={(event) =>
                                saveSetting('autoFetchOnlyWhenFocused', event.target.checked)
                            }
                        />
                        <span>{SETTING_TEXT.autoFetchOnlyWhenFocused.label}</span>
                    </label>
                )}
            </ChoiceSetting>
        </div>
    )
}
