import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { crc32c } from './crc32c'
import { decompressSnappy } from './snappy'
import { ByteReader } from './varint'

// The formats are described in LevelDB's doc/log_format.md and doc/table_format.md.

const LOG_BLOCK_SIZE = 32768
const LOG_HEADER_SIZE = 7
const TABLE_FOOTER_SIZE = 48
const TABLE_MAGIC = 0xdb4775248b80fb57n

interface Record {
    sequence: bigint
    // Null for a deletion.
    value: Buffer | null
}

/** Keeps the newest record of each key. */
class Records {
    readonly byKey = new Map<string, Record & { key: Buffer }>()

    add(key: Buffer, sequence: bigint, value: Buffer | null): void {
        const id = key.toString('latin1')
        const current = this.byKey.get(id)
        if (current === undefined || current.sequence < sequence) this.byKey.set(id, { key, sequence, value })
    }
}

function maskedCrc(crc: number): number {
    return ((((crc >>> 15) | (crc << 17)) >>> 0) + 0xa282ead8) >>> 0
}

/** The write batches in a `.log` file. Reading stops at the first damaged or half-written record. */
function logBatches(file: Buffer): Buffer[] {
    const batches: Buffer[] = []
    let fragments: Buffer[] = []
    let position = 0
    while (position + LOG_HEADER_SIZE <= file.length) {
        const blockLeft = LOG_BLOCK_SIZE - (position % LOG_BLOCK_SIZE)
        if (blockLeft < LOG_HEADER_SIZE) {
            position += blockLeft
            continue
        }
        const checksum = file.readUInt32LE(position)
        const length = file.readUInt16LE(position + 4)
        const type = file[position + 6]
        if (type === 0 && length === 0 && checksum === 0) break
        const end = position + LOG_HEADER_SIZE + length
        if (end > file.length || maskedCrc(crc32c(file.subarray(position + 6, end))) !== checksum) break
        const data = file.subarray(position + LOG_HEADER_SIZE, end)
        position = end
        if (type === 1) batches.push(data)
        else if (type === 2) fragments = [data]
        else if (type === 3) fragments.push(data)
        else if (type === 4 && fragments.length > 0) {
            batches.push(Buffer.concat([...fragments, data]))
            fragments = []
        }
    }
    return batches
}

function addBatch(batch: Buffer, records: Records): void {
    const reader = new ByteReader(batch, 12)
    const firstSequence = batch.readBigUInt64LE(0)
    const count = batch.readUInt32LE(8)
    for (let index = 0; index < count; index++) {
        const type = reader.slice(1)[0]
        const key = reader.lengthPrefixed()
        records.add(key, firstSequence + BigInt(index), type === 1 ? reader.lengthPrefixed() : null)
    }
}

function readBlock(file: Buffer, handle: ByteReader): Buffer {
    const offset = handle.varint()
    const size = handle.varint()
    const contents = file.subarray(offset, offset + size)
    const compression = file[offset + size]
    if (compression === 0) return contents
    if (compression === 1) return decompressSnappy(contents)
    throw new Error(`Unknown block compression ${compression}`)
}

function* blockEntries(block: Buffer): Generator<{ key: Buffer; value: Buffer }> {
    const restartCount = block.readUInt32LE(block.length - 4)
    const end = block.length - 4 - 4 * restartCount
    const reader = new ByteReader(block.subarray(0, end))
    let key = Buffer.alloc(0)
    while (!reader.isDone) {
        const shared = reader.varint()
        const unshared = reader.varint()
        const valueLength = reader.varint()
        key = Buffer.concat([key.subarray(0, shared), reader.slice(unshared)])
        yield { key, value: reader.slice(valueLength) }
    }
}

function addTable(file: Buffer, records: Records): void {
    if (file.length < TABLE_FOOTER_SIZE || file.readBigUInt64LE(file.length - 8) !== TABLE_MAGIC)
        throw new Error('Not a LevelDB table')
    const footer = new ByteReader(file, file.length - TABLE_FOOTER_SIZE)
    footer.varint() // The metaindex block's offset and size
    footer.varint()
    for (const { value: handle } of blockEntries(readBlock(file, footer))) {
        for (const { key, value } of blockEntries(readBlock(file, new ByteReader(handle)))) {
            const trailer = key.readBigUInt64LE(key.length - 8)
            records.add(
                key.subarray(0, key.length - 8),
                trailer >> 8n,
                (trailer & 0xffn) === 1n ? value : null
            )
        }
    }
}

/**
 * The current key and value of each record in the LevelDB database in `folder`, read straight from its files without
 * opening the database, so the program using the database keeps the lock and nothing is written.
 *
 * shortcut: reads every table file in the folder instead of the live set the MANIFEST lists, so a table that
 * compaction has replaced but not yet deleted can bring back a deleted key. Read the MANIFEST if that matters.
 */
export function readLevelDb(folder: string): { key: Buffer; value: Buffer }[] {
    const records = new Records()
    const names = readdirSync(folder)
    for (const name of names.filter((name) => /^\d+\.(ldb|sst)$/.test(name))) {
        try {
            addTable(readFileSync(join(folder, name)), records)
        } catch {
            // A table that compaction is still writing or has just deleted can't be read. Its records are also in other files.
        }
    }
    for (const name of names.filter((name) => /^\d+\.log$/.test(name)))
        for (const batch of logBatches(readFileSync(join(folder, name)))) addBatch(batch, records)
    return [...records.byKey.values()].flatMap(({ key, value }) => (value === null ? [] : [{ key, value }]))
}
