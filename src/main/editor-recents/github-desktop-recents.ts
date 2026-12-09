import { join } from 'node:path'
import { deserialize } from 'node:v8'
import { readLevelDb } from './leveldb/leveldb'
import { ByteReader } from './leveldb/varint'

// GitHub Desktop keeps its repositories in the IndexedDB database "Database", in the object store "repositories",
// and the ids of the repositories recently selected in GitHub Desktop in local storage. Chromium stores both in LevelDB; the key and value formats
// are those of Chromium's content/browser/indexed_db/indexed_db_leveldb_coding.cc.

const DATABASE_NAME = 'Database'
const STORE_NAME = 'repositories'
const RECENT_IDS_KEY = Buffer.from('_file://\x00\x01recently-selected-repositories', 'latin1')

const DATABASE_NAME_KEY_TYPE = 201
const OBJECT_STORE_META_KEY_TYPE = 50
const OBJECT_STORE_NAME_FIELD = 0
const OBJECT_STORE_DATA_INDEX = 1
const NUMBER_KEY_TYPE = 3
const BLINK_TRAILER_VERSION = 21
const BLINK_TRAILER_TAG = 0xfe
// The tag, an 8-byte offset and a 4-byte size.
const BLINK_TRAILER_SIZE = 13

interface KeyPrefix {
    databaseId: number
    storeId: number
    indexId: number
    length: number
}

/** The database, object store and index ids at the start of `key`. The key's first byte gives the byte size of each id. */
function keyPrefixOf(key: Buffer): KeyPrefix | null {
    const sizes = [(key[0] >> 5) + 1, ((key[0] >> 2) & 7) + 1, (key[0] & 3) + 1]
    const ids: number[] = []
    let position = 1
    for (const size of sizes) {
        if (size > 6 || position + size > key.length) return null
        ids.push(key.readUIntLE(position, size))
        position += size
    }
    return { databaseId: ids[0], storeId: ids[1], indexId: ids[2], length: position }
}

function utf16BigEndian(bytes: Buffer): string {
    return Buffer.from(bytes).swap16().toString('utf16le')
}

function stringWithLength(reader: ByteReader): string {
    return utf16BigEndian(reader.slice(reader.varint() * 2))
}

/** The JavaScript value in a stored IndexedDB record: a version number, Blink's header, then V8's serialization. */
function storedValueOf(value: Buffer): unknown {
    const reader = new ByteReader(value)
    reader.varint()
    const [tag, version] = reader.slice(2)
    if (tag !== 0xff) throw new Error('Not a serialized value')
    if (version >= BLINK_TRAILER_VERSION && reader.bytes[reader.position] === BLINK_TRAILER_TAG)
        reader.slice(BLINK_TRAILER_SIZE)
    return deserialize(reader.bytes.subarray(reader.position))
}

export interface GitHubDesktopRepository {
    id: number
    path: string
}

/** The repositories in GitHub Desktop's IndexedDB records. */
export function gitHubDesktopRepositoriesOf(
    records: { key: Buffer; value: Buffer }[]
): GitHubDesktopRepository[] {
    const withPrefix = records.flatMap((record) => {
        const prefix = keyPrefixOf(record.key)
        return prefix === null ? [] : [{ ...record, prefix }]
    })
    const databaseId = withPrefix.find(({ key, prefix }) => {
        if (prefix.databaseId !== 0 || key[prefix.length] !== DATABASE_NAME_KEY_TYPE) return false
        const reader = new ByteReader(key, prefix.length + 1)
        stringWithLength(reader) // The origin, such as file__0@1
        return stringWithLength(reader) === DATABASE_NAME
    })
    if (databaseId === undefined) return []
    const database = new ByteReader(databaseId.value).varint()
    const store = withPrefix.find(({ key, value, prefix }) => {
        if (
            prefix.databaseId !== database ||
            prefix.storeId !== 0 ||
            key[prefix.length] !== OBJECT_STORE_META_KEY_TYPE
        )
            return false
        const reader = new ByteReader(key, prefix.length + 1)
        reader.varint()
        return reader.slice(1)[0] === OBJECT_STORE_NAME_FIELD && utf16BigEndian(value) === STORE_NAME
    })
    if (store === undefined) return []
    const storeId = new ByteReader(store.key, store.prefix.length + 1).varint()

    return withPrefix.flatMap(({ key, value, prefix }) => {
        if (
            prefix.databaseId !== database ||
            prefix.storeId !== storeId ||
            prefix.indexId !== OBJECT_STORE_DATA_INDEX
        )
            return []
        if (key[prefix.length] !== NUMBER_KEY_TYPE || key.length < prefix.length + 9) return []
        let repository: { path?: unknown; missing?: unknown } | null
        try {
            repository = storedValueOf(value) as typeof repository
        } catch {
            return []
        }
        if (typeof repository?.path !== 'string' || repository.missing === true) return []
        return [{ id: key.readDoubleLE(prefix.length + 1), path: repository.path }]
    })
}

/** The repository ids GitHub Desktop stored as recently selected, most recent first. */
export function recentIdsOf(records: { key: Buffer; value: Buffer }[]): number[] {
    const value = records.find(({ key }) => key.equals(RECENT_IDS_KEY))?.value
    if (value === undefined) return []
    // Local storage values start with 1 for Latin-1 text and 0 for UTF-16.
    const text = value.subarray(1).toString(value[0] === 1 ? 'latin1' : 'utf16le')
    return text.split(',').filter(Boolean).map(Number).filter(Number.isInteger)
}

/**
 * The paths of the repositories in GitHub Desktop, whose data is in `userDataFolder`: the recently selected ones first,
 * then the rest, most recently added first.
 */
export function readGitHubDesktopPaths(userDataFolder: string): string[] {
    const repositories = gitHubDesktopRepositoriesOf(
        readLevelDb(join(userDataFolder, 'IndexedDB', 'file__0.indexeddb.leveldb'))
    )
    let recentIds: number[] = []
    try {
        recentIds = recentIdsOf(readLevelDb(join(userDataFolder, 'Local Storage', 'leveldb')))
    } catch {
        // Without the recent ids, the newest repositories come first.
    }
    const rankOf = (id: number): number => {
        const rank = recentIds.indexOf(id)
        return rank === -1 ? recentIds.length : rank
    }
    return repositories
        .sort((first, second) => rankOf(first.id) - rankOf(second.id) || second.id - first.id)
        .map((repository) => repository.path)
}
