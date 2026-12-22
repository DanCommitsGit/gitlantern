import { CommandLineOnlyLabel } from './CommandLineOnlyLabel'
import type { ConfigKey } from './config-model'
import { configRowId } from './config-text'
import { ConfigKeyValues } from './ConfigKeyValues'
import { SettingName } from './SettingName'

/** A key with its values in the tab's file, and the values other files give it. */
export function ConfigKeyRow({ configKey }: { configKey: ConfigKey }): React.JSX.Element {
    return (
        <div className="setting-row" id={configRowId(configKey.normalizedName)}>
            <div className="flex items-start gap-4">
                <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <SettingName keyName={configKey.name} documentedName={configKey.documentedName} />
                    {configKey.effect === 'command-line-only' && <CommandLineOnlyLabel />}
                </div>
                <ConfigKeyValues configKey={configKey} />
            </div>
        </div>
    )
}
