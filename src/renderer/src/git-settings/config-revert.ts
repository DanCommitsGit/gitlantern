import type { GitConfigEntry, GitConfigOperation } from '../../../shared/git-config'

/** The value to write to restore a setting. Git can't write a key without a value, so this gives `true`, which on/off settings read the same way. */
export function writableValue({ value, hasNoValue }: Pick<GitConfigEntry, 'value' | 'hasNoValue'>): string {
    return hasNoValue ? 'true' : value
}

/** True when both lists hold the same values, whatever their order. */
export function hasSameValues(first: readonly string[], second: readonly string[]): boolean {
    return first.length === second.length && first.toSorted().join('\0') === second.toSorted().join('\0')
}

/**
 * The changes that put the values `current` back to the `original` ones, for one key in one file. A key with
 * several values gets back the values it had, though not necessarily in their order.
 */
export function planRevert(original: readonly string[], current: readonly string[]): GitConfigOperation[] {
    if (original.length === 1 && current.length === 1) return [{ kind: 'set', value: original[0] }]
    if (original.length === 0 && current.length === 1) return [{ kind: 'unset' }]

    const missing = [...original]
    const extra: string[] = []
    for (const value of current) {
        const index = missing.indexOf(value)
        if (index === -1) extra.push(value)
        else missing.splice(index, 1)
    }
    return [
        ...extra.map((value): GitConfigOperation => ({ kind: 'remove-value', value })),
        ...missing.map((value): GitConfigOperation => ({ kind: 'add', value }))
    ]
}
