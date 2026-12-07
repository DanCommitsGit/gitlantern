import Store, { type Options } from 'electron-store'
import { writeFileSync } from 'node:fs'
import { logError, logWarning } from './log'
import {
    repairStoredData,
    type StoredDataPreviousKeys,
    type StoredDataRepairs,
    type StoredDataReset
} from './stored-data'

type RepairedStoreOptions<Data extends Record<keyof Data, unknown>> = Omit<
    Options<Data>,
    'defaults' | 'schema' | 'rootSchema' | 'deserialize'
> & { defaults: Data; previousKeys?: StoredDataPreviousKeys<Data> }

// Long enough to show what was wrong, short enough that a pasted value doesn't flood the log.
const MAX_LOGGED_VALUE_LENGTH = 200

function backUpUnreadableFile(path: string, text: string, readError: unknown): void {
    // A time in the name keeps each backup when the file becomes unreadable again. Windows file names can't hold colons.
    const backupPath = `${path}.${new Date().toISOString().replaceAll(':', '-')}.bak`
    try {
        writeFileSync(backupPath, text, { flag: 'wx' })
        logError(`Could not read ${path}, so it was reset. The old file is in ${backupPath}`, readError)
    } catch (backupError) {
        logError(`Could not read ${path}, so it was reset without a backup`, backupError)
    }
}

function describeReset(path: string, reset: StoredDataReset): string {
    const storedText = JSON.stringify(reset.storedValue) ?? String(reset.storedValue)
    const shownValue =
        storedText.length > MAX_LOGGED_VALUE_LENGTH
            ? `${storedText.slice(0, MAX_LOGGED_VALUE_LENGTH)}…`
            : storedText
    return reset.key === null
        ? `${path} held ${shownValue} instead of an object, so every value was reset`
        : `${path} held an invalid ${reset.key}, so it was repaired. The stored value was ${shownValue}`
}

/** An electron-store whose file is repaired key by key each time it's read. */
export function createRepairedStore<Data extends Record<keyof Data, unknown>>(
    options: RepairedStoreOptions<Data>,
    repairs: StoredDataRepairs<Data>
): Store<Data> {
    const { previousKeys, ...storeOptions } = options
    let storePath: string | null = null
    let repairedWhileOpening = false
    let unreadableWhileOpening: { text: string; error: unknown } | null = null
    let resetsWhileOpening: StoredDataReset[] = []
    // Every get reads the file again, so a value that stays invalid on disk would be logged on each read.
    const loggedResets = new Set<string>()

    function logResets(path: string, resets: StoredDataReset[]): void {
        for (const reset of resets) {
            const message = describeReset(path, reset)
            if (loggedResets.has(message)) continue
            loggedResets.add(message)
            logWarning(message)
        }
    }

    const store = new Store<Data>({
        ...storeOptions,
        defaults: options.defaults as Options<Data>['defaults'],
        // Repairs handle every key, so only text that isn't JSON or is too large gets here.
        clearInvalidConfig: true,
        deserialize: (text) => {
            try {
                const { data, changed, resets } = repairStoredData(
                    text,
                    options.defaults,
                    repairs,
                    previousKeys
                )
                repairedWhileOpening ||= changed
                if (storePath === null) resetsWhileOpening = resets
                else logResets(storePath, resets)
                return data
            } catch (error) {
                // The path is only known once the constructor returns.
                if (storePath === null) unreadableWhileOpening = { text, error }
                else backUpUnreadableFile(storePath, text, error)
                throw error
            }
        }
    })
    storePath = store.path
    logResets(storePath, resetsWhileOpening)

    if (unreadableWhileOpening !== null) {
        const { text, error } = unreadableWhileOpening
        backUpUnreadableFile(storePath, text, error)
    }

    if (repairedWhileOpening) {
        // Saves the repaired values, so the file holds what the app reads.
        try {
            const repairedData = store.store
            store.store = repairedData
        } catch (error) {
            logError(`Could not save the repaired ${store.path}`, error)
        }
    }
    return store
}
