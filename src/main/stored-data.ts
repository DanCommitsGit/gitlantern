// Each repair returns the stored value, a cleaned copy of it, or undefined to use the default.
export type StoredDataRepairs<Data> = {
    [Key in keyof Data]: (value: unknown) => Data[Key] | undefined
}

/**
 * Changes a file's data from one format to the next. Change N moves a file from format N - 1 to N, and the
 * number of changes is the current format. A change runs again if saving its result fails, so running it
 * twice must give the same result.
 */
export type StoredDataChange = (stored: Record<string, unknown>) => void

/** The key in each file that holds its format. A file without it, or with a value that isn't a whole number from 0 up, is format 0. */
export const FORMAT_VERSION_KEY = 'formatVersion'

/** Moves the value under `previousKey` to `key`. If `key` already has a value, the old one is dropped. */
export function renameStoredKey(stored: Record<string, unknown>, previousKey: string, key: string): void {
    if (!Object.hasOwn(stored, previousKey)) return
    if (!Object.hasOwn(stored, key)) stored[key] = stored[previousKey]
    delete stored[previousKey]
}

/** A stored value the repairs rejected or cleaned. `key` is null when the whole file wasn't a JSON object. */
export interface StoredDataReset {
    key: string | null
    storedValue: unknown
}

export interface RepairedData<Data> {
    data: Data
    changed: boolean
    resets: StoredDataReset[]
    /** The formats the file moved from and to, or null when no change ran. */
    formatChange: { from: number; to: number } | null
}

// conf parses the whole file on every read, and real files are a few hundred bytes.
export const MAX_STORED_DATA_LENGTH = 1_000_000

export function isPlainObject(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * Parses a store's file and repairs each known key on its own, so one bad key doesn't cost the
 * others. Unknown keys are kept, since a newer version of the app may have written them.
 * `changes` run first, in order, from the file's format up to the current one. A file from a newer
 * format keeps its format and runs none of them.
 * `resets` lists each stored value that was invalid or cleaned (such as a list with a bad item removed), or the whole
 * file when it isn't an object.
 * Throws a SyntaxError for text that isn't JSON or is longer than MAX_STORED_DATA_LENGTH.
 */
export function repairStoredData<Data extends object>(
    text: string,
    defaults: Data,
    repairs: StoredDataRepairs<Data>,
    changes: readonly StoredDataChange[] = []
): RepairedData<Data> {
    if (text.length > MAX_STORED_DATA_LENGTH) throw new SyntaxError('The file is too large')
    const parsed: unknown = JSON.parse(text.replace(/^\uFEFF/, ''))
    const stored: Record<string, unknown> = isPlainObject(parsed) ? { ...parsed } : {}
    const resets: StoredDataReset[] = isPlainObject(parsed) ? [] : [{ key: null, storedValue: parsed }]

    const storedFormat = stored[FORMAT_VERSION_KEY]
    const fileFormat =
        Number.isInteger(storedFormat) && (storedFormat as number) >= 0 ? (storedFormat as number) : 0
    let formatChange: RepairedData<Data>['formatChange'] = null
    if (isPlainObject(parsed) && fileFormat < changes.length) {
        for (const change of changes.slice(fileFormat)) change(stored)
        formatChange = { from: fileFormat, to: changes.length }
    }
    stored[FORMAT_VERSION_KEY] = Math.max(fileFormat, changes.length)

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

    return { data, changed: JSON.stringify(data) !== JSON.stringify(parsed), resets, formatChange }
}
