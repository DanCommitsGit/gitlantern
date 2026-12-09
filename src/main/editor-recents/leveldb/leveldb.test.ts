import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { readLevelDb } from './leveldb'
import { logFile, tableFile } from './leveldb-fixture'
import { decompressSnappy } from './snappy'

describe('decompressSnappy', () => {
    it('expands a literal followed by a copy that overlaps it', () => {
        // Length 12, the literal "abc", then a copy of 9 bytes from 3 bytes back.
        const compressed = Buffer.from([12, 0x08, ...Buffer.from('abc'), 0x15, 3])
        expect(decompressSnappy(compressed).toString()).toBe('abcabcabcabc')
    })

    it('throws on a copy from before the start', () => {
        expect(() => decompressSnappy(Buffer.from([4, 0x01, 9]))).toThrow()
    })
})

describe('readLevelDb', () => {
    const folder = mkdtempSync(join(tmpdir(), 'gitlantern-leveldb-'))
    afterAll(() => rmSync(folder, { recursive: true, force: true }))
    const text = (value: string): Buffer => Buffer.from(value)

    writeFileSync(
        join(folder, '000005.ldb'),
        tableFile(
            [
                { key: text('changed'), sequence: 1n, value: text('old') },
                { key: text('deleted'), sequence: 2n, value: text('gone') },
                { key: text('kept'), sequence: 3n, value: text('table') }
            ],
            { compress: true }
        )
    )
    writeFileSync(
        join(folder, '000006.ldb'),
        tableFile([{ key: text('plain'), sequence: 4n, value: text('block') }])
    )
    writeFileSync(
        join(folder, '000007.log'),
        logFile(
            [
                { key: text('changed'), sequence: 10n, value: text('new') },
                { key: text('deleted'), sequence: 11n, value: null }
            ],
            { halfWrittenTail: true }
        )
    )
    writeFileSync(join(folder, 'LOCK'), '')

    it('keeps the newest value of each key, drops deleted keys and skips a half-written record', () => {
        const records = Object.fromEntries(
            readLevelDb(folder).map(({ key, value }) => [key.toString(), value.toString()])
        )
        expect(records).toEqual({ changed: 'new', kept: 'table', plain: 'block' })
    })
})
