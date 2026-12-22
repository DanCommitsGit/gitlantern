import type { GitConfigEntry } from './git-config'

// Git reads a key with no value as true and an empty value as false. A number is true unless it is zero.
export function readGitBoolean({
    value,
    hasNoValue
}: Pick<GitConfigEntry, 'value' | 'hasNoValue'>): 'true' | 'false' | null {
    if (hasNoValue) return 'true'
    const text = value.toLowerCase()
    if (['true', 'yes', 'on'].includes(text)) return 'true'
    if (['false', 'no', 'off', ''].includes(text)) return 'false'
    if (/^[+-]?\d+$/.test(text)) return Number(text) === 0 ? 'false' : 'true'
    return null
}
