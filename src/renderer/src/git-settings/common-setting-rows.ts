import type { DocumentedConfigKey, GitConfigEntry, GitConfigSnapshot } from '../../../shared/git-config'
import { configEffectOf } from '../../../shared/git-config-effects'
import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { COMMON_GROUPS, COMMON_SETTINGS, type CommonGroup, type CommonSetting } from './common-settings'

function isOnPlatform(setting: CommonSetting, platform: string): boolean {
    return setting.isWindowsOnly !== true || platform === 'win32'
}

/** The names of the remotes that have a URL in any file. A name can contain dots. */
export function remoteNames(entries: readonly GitConfigEntry[]): string[] {
    return [...new Set(entries.flatMap(({ name }) => /^remote\.(.+)\.url$/.exec(name)?.[1] ?? []))]
}

/** The Common page's groups that have rows, with the remotes filled in as choices. */
export function visibleCommonGroups(
    platform: string,
    snapshot: GitConfigSnapshot
): { group: CommonGroup; settings: CommonSetting[] }[] {
    const remotes = snapshot.hasRepository ? remoteNames(snapshot.entries) : []
    const settings = COMMON_SETTINGS.filter(
        (setting) => isOnPlatform(setting, platform) && (!setting.choosesRemote || remotes.length >= 2)
    ).map((setting) =>
        setting.choosesRemote
            ? { ...setting, choices: remotes.map((name) => ({ value: name, label: name })) }
            : setting
    )
    return COMMON_GROUPS.map((group) => ({
        group,
        settings: settings.filter((setting) => setting.group === group)
    })).filter((visible) => visible.settings.length > 0)
}

/** The documented keys, plus any key on the Common page that git's own list leaves out. */
export function withCommonKeys(
    documentedKeys: readonly DocumentedConfigKey[],
    platform: string
): DocumentedConfigKey[] {
    const documented = new Set(documentedKeys.map(({ name }) => normalizeConfigKey(name)))
    const missing = COMMON_SETTINGS.filter(
        (setting) => isOnPlatform(setting, platform) && !documented.has(normalizeConfigKey(setting.key))
    )
    return [...documentedKeys, ...missing.map(({ key }) => ({ name: key, effect: configEffectOf(key) }))]
}
