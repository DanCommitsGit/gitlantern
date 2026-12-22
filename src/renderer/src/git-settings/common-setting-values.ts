import { readGitBoolean } from '../../../shared/git-boolean'
import type { GitConfigEntry } from '../../../shared/git-config'
import type { CommonSetting, SettingChoice } from './common-settings'

/** A setting that is picked from a list, with the list filled in. */
export type ChoiceSetting = CommonSetting & { choices: readonly SettingChoice[] }

type StoredValue = Pick<GitConfigEntry, 'name' | 'value' | 'hasNoValue'>

function readValue(valueKind: CommonSetting['valueKind'], stored: StoredValue): string | null {
    if (valueKind === 'boolean') return readGitBoolean(stored)
    if (valueKind === 'pull-rebase') {
        return ['merges', 'm'].includes(stored.value) ? 'merges' : readGitBoolean(stored)
    }
    if (valueKind === 'fast-forward') return stored.value === 'only' ? 'only' : readGitBoolean(stored)
    if (valueKind === 'autocrlf') {
        return stored.value.toLowerCase() === 'input' ? 'input' : readGitBoolean(stored)
    }
    if (stored.hasNoValue) return null
    return valueKind === 'push-default' && stored.value === 'tracking' ? 'upstream' : stored.value
}

/** The choice git takes the stored value to mean, or null when it is none of them. */
export function matchingChoice(setting: ChoiceSetting, stored: StoredValue): SettingChoice | null {
    const value = readValue(setting.valueKind, stored)
    return setting.choices.find((choice) => choice.value === value) ?? null
}
