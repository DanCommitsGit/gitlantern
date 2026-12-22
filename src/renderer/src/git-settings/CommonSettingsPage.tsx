import type { GitConfigSnapshot } from '../../../shared/git-config'
import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { visibleCommonGroups } from './common-setting-rows'
import { CommonSettingRow } from './CommonSettingRow'
import type { ConfigSection } from './config-model'

/** The most used settings under plain names, in groups. */
export function CommonSettingsPage({
    snapshot,
    sections
}: {
    snapshot: GitConfigSnapshot
    sections: readonly ConfigSection[]
}): React.JSX.Element {
    const keys = new Map(
        sections.flatMap(({ items }) =>
            items.flatMap((item) => (item.kind === 'key' ? [[item.key.normalizedName, item.key]] : []))
        )
    )
    return (
        <>
            {visibleCommonGroups(window.api.platform, snapshot).map(({ group, settings }) => (
                <section key={group}>
                    <h4 className="pt-3 text-label text-ink-3">{group}</h4>
                    {settings.map((setting) => (
                        <CommonSettingRow
                            key={setting.key}
                            setting={setting}
                            configKey={keys.get(normalizeConfigKey(setting.key))!}
                        />
                    ))}
                </section>
            ))}
        </>
    )
}
