// Each repair returns the stored value, a cleaned copy of it, or undefined to use the default.
export type StoredDataRepairs<Data> = {
    [Key in keyof Data]: (value: unknown) => Data[Key] | undefined
}

export type StoredDataPreviousKeys<Data> = Partial<Record<keyof Data, string>>

/** A stored value the repairs rejected or cleaned. `key` is null when the whole file wasn't a JSON object. */
export interface StoredDataReset {
    key: string | null
    storedValue: unknown
}

export interface RepairedData<Data> {
    data: Data
    changed: boolean
    resets: StoredDataReset[]
}

// conf parses the whole file on every read, and real files are a few hundred bytes.
export const MAX_STORED_DATA_LENGTH = 1_000_000

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Parses a store's file and repairs each known key on its own, so one bad key doesn't cost the
 * others. Unknown keys are kept, since a newer version of the app may have written them.
 * `previousKeys` maps each current key to the name older versions saved it under. A value under
 * the old name moves to the current key. If the current key already has a value, the old one is
 * dropped.
 * `resets` lists each stored value that was invalid or cleaned (such as a list with a bad item removed), or the whole
 * file when it isn't an object.
 * Throws a SyntaxError for text that isn't JSON or is longer than MAX_STORED_DATA_LENGTH.
 */
export function repairStoredData<Data extends object>(
    text: string,
    defaults: Data,
    repairs: StoredDataRepairs<Data>,
    previousKeys: StoredDataPreviousKeys<Data> = {}
): RepairedData<Data> {
    if (text.length > MAX_STORED_DATA_LENGTH) throw new SyntaxError('The file is too large')
    const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
    const stored: Record<string, unknown> = isPlainObject(parsed) ? { ...parsed } : {}
    const resets: StoredDataReset[] = isPlainObject(parsed) ? [] : [{ key: null, storedValue: parsed }]

    for (const [key, previousKey] of Object.entries(previousKeys) as [string, string][]) {
        if (!Object.hasOwn(stored, previousKey)) continue
        if (!Object.hasOwn(stored, key)) stored[key] = stored[previousKey]
        delete stored[previousKey]
    }

    const keys = Object.keys(defaults) as (keyof Data & string)[]

    const repairedKeys = Object.fromEntries(
        keys.map((key) => {
            if (!Object.hasOwn(stored, key)) return [key, defaults[key]]
            const repaired = repairs[key](stored[key])
            if (JSON.stringify(repaired) !== JSON.stringify(stored[key])) {
                resets.push({ key, storedValue: stored[key] })
            }
            return [key, repaired === undefined ? defaults[key] : repaired]
        })
    )
    const data = { ...stored, ...repairedKeys } as Data

    return { data, changed: JSON.stringify(data) !== JSON.stringify(parsed), resets }
}
