import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { COMMON_SETTINGS } from './common-settings'
import { SETTING_NAMES } from './setting-names'

const namesByKey = new Map(
    [...Object.entries(SETTING_NAMES), ...COMMON_SETTINGS.map(({ key, label }) => [key, label] as const)].map(
        ([key, name]) => [normalizeConfigKey(key), name]
    )
)

/**
 * The plain name of a key. An instance, such as `remote.origin.url`, has the name of its documented key,
 * `remote.<name>.url`.
 */
export function plainSettingName(key: string, documentedName: string | null = null): string | undefined {
    return namesByKey.get(normalizeConfigKey(documentedName ?? key))
}
