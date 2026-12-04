import { ChoiceSetting } from './ChoiceSetting'
import { SETTING_TEXT } from './setting-text'
import { useSettings } from './settings-context'

export function RefreshSettings(): React.JSX.Element {
    const { settings, saveSetting } = useSettings()

    return (
        <ChoiceSetting settingKey="refreshTrigger">
            {settings.refreshTrigger === 'repository-change' && (
                <label className="setting-check mt-2.5">
                    <input
                        type="checkbox"
                        checked={settings.refreshOnlyWhenFocused}
                        onChange={(event) => saveSetting('refreshOnlyWhenFocused', event.target.checked)}
                    />
                    <span>{SETTING_TEXT.refreshOnlyWhenFocused.label}</span>
                </label>
            )}
            <p className="mt-2.5 text-small text-ink-2">{SETTING_TEXT.refreshTrigger.description}</p>
        </ChoiceSetting>
    )
}
