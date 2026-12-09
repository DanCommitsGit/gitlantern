import { crc32c } from './crc32c'

// Writes small LevelDB files for tests, following LevelDB's doc/log_format.md and doc/table_format.md.

export interface FixtureRecord {
    key: Buffer
    sequence: bigint
    // Null for a deletion.
    value: Buffer | null
}

function varint(value: number): Buffer {
    const bytes: number[] = []
    for (; value >= 0x80; value = Math.floor(value / 128)) bytes.push((value % 128) | 0x80)
    bytes.push(value)
    return Buffer.from(bytes)
}

function lengthPrefixed(bytes: Buffer): Buffer {
    return Buffer.concat([varint(bytes.length), bytes])
}

function maskedCrc(crc: number): number {
    return ((((crc >>> 15) | (crc << 17)) >>> 0) + 0xa282ead8) >>> 0
}

/** A `.log` file with one write batch per record. `halfWrittenTail` adds a record cut off partway. */
export function logFile(records: FixtureRecord[], { halfWrittenTail = false } = {}): Buffer {
    const chunks = records.map(({ key, sequence, value }) => {
        const header = Buffer.alloc(12)
        header.writeBigUInt64LE(sequence)
        header.writeUInt32LE(1, 8)
        const batch = Buffer.concat([
            header,
            Buffer.from([value === null ? 0 : 1]),
            lengthPrefixed(key),
            ...(value === null ? [] : [lengthPrefixed(value)])
        ])
        const recordHeader = Buffer.alloc(7)
        recordHeader.writeUInt16LE(batch.length, 4)
        recordHeader[6] = 1
        recordHeader.writeUInt32LE(maskedCrc(crc32c(Buffer.concat([recordHeader.subarray(6), batch]))))
        return Buffer.concat([recordHeader, batch])
    })
    const file = Buffer.concat(chunks)
    return halfWrittenTail ? Buffer.concat([file, chunks[0].subarray(0, chunks[0].length - 3)]) : file
}

/** Snappy data made only of literals. */
function snappyLiterals(bytes: Buffer): Buffer {
    const literals: Buffer[] = []
    for (let start = 0; start < bytes.length; start += 60) {
        const literal = bytes.subarray(start, start + 60)
        literals.push(Buffer.from([(literal.length - 1) << 2]), literal)
    }
    return Buffer.concat([varint(bytes.length), ...literals])
}

function block(entries: { key: Buffer; value: Buffer }[]): Buffer {
    const restarts = Buffer.alloc(8) // One restart point at 0, then the count of restart points.
    restarts.writeUInt32LE(1, 4)
    return Buffer.concat([
        ...entries.flatMap(({ key, value }) => [
            varint(0),
            varint(key.length),
            varint(value.length),
            key,
            value
        ]),
        restarts
    ])
}

/** A table file holding `records` in one data block, Snappy-compressed when `compress` is set. */
export function tableFile(records: FixtureRecord[], { compress = false } = {}): Buffer {
    const internalKeys = records.map(({ key, sequence, value }) => {
        const trailer = Buffer.alloc(8)
        trailer.writeBigUInt64LE((sequence << 8n) | (value === null ? 0n : 1n))
        return { key: Buffer.concat([key, trailer]), value: value ?? Buffer.alloc(0) }
    })
    const dataBlock = block(internalKeys)
    const storedData = compress ? snappyLiterals(dataBlock) : dataBlock
    const dataWithTrailer = Buffer.concat([storedData, Buffer.from([compress ? 1 : 0, 0, 0, 0, 0])])
    const indexBlock = block([
        {
            key: internalKeys[internalKeys.length - 1].key,
            value: Buffer.concat([varint(0), varint(storedData.length)])
        }
    ])
    const indexWithTrailer = Buffer.concat([indexBlock, Buffer.alloc(5)])
    const footer = Buffer.alloc(48)
    const handles = Buffer.concat([
        varint(0),
        varint(0),
        varint(dataWithTrailer.length),
        varint(indexBlock.length)
    ])
    handles.copy(footer)
    footer.writeBigUInt64LE(0xdb4775248b80fb57n, 40)
    return Buffer.concat([dataWithTrailer, indexWithTrailer, footer])
}
