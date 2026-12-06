import { useId } from 'react'
import { SETTING_TEXT } from './setting-text'
import { useSettings } from './settings-context'
import { HighlightedText } from '../search/SearchHighlight'

function CheckSetting({ settingKey }: { settingKey: 'commandCard' | 'commandBar' }): React.JSX.Element {
    const { settings, saveSetting } = useSettings()
    const descriptionId = useId()
    const text = SETTING_TEXT[settingKey]

    return (
        <div>
            <label className="setting-check">
                <input
                    type="checkbox"
                    checked={settings[settingKey]}
                    aria-describedby={descriptionId}
                    onChange={(event) => saveSetting(settingKey, event.target.checked)}
                />
                <span className="font-medium">
                    <HighlightedText text={text.label} />
                </span>
            </label>
            <p className="mt-1 pl-5.75 text-small text-ink-2" id={descriptionId}>
                <HighlightedText text={text.description} />
            </p>
        </div>
    )
}

export function HintsAndCommandsSettings(): React.JSX.Element {
    return (
        <div className="panel flex flex-col gap-3 px-3.5 py-3">
            <CheckSetting settingKey="commandCard" />
            <CheckSetting settingKey="commandBar" />
        </div>
    )
}
