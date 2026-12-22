import type { GitConfigEntry } from '../../../shared/git-config'
import type { CommonSetting, SettingChoice } from './common-settings'

/** A setting that is picked from a list, with the list filled in. */
export type ChoiceSetting = CommonSetting & { choices: readonly SettingChoice[] }

type StoredValue = Pick<GitConfigEntry, 'name' | 'value' | 'hasNoValue'>

// Git reads a key with no value as true and an empty value as false. A number is true unless it is zero.
function readBoolean({ value, hasNoValue }: StoredValue): 'true' | 'false' | null {
    if (hasNoValue) return 'true'
    const text = value.toLowerCase()
    if (['true', 'yes', 'on'].includes(text)) return 'true'
    if (['false', 'no', 'off', ''].includes(text)) return 'false'
    if (/^[+-]?\d+$/.test(text)) return Number(text) === 0 ? 'false' : 'true'
    return null
}

function readValue(valueKind: CommonSetting['valueKind'], stored: StoredValue): string | null {
    if (valueKind === 'boolean') return readBoolean(stored)
    if (valueKind === 'autocrlf') {
        return stored.value.toLowerCase() === 'input' ? 'input' : readBoolean(stored)
    }
    if (stored.hasNoValue) return null
    return valueKind === 'push-default' && stored.value === 'tracking' ? 'upstream' : stored.value
}

/** The choice git takes the stored value to mean, or null when it is none of them. */
export function matchingChoice(setting: ChoiceSetting, stored: StoredValue): SettingChoice | null {
    const value = readValue(setting.valueKind, stored)
    return setting.choices.find((choice) => choice.value === value) ?? null
}
