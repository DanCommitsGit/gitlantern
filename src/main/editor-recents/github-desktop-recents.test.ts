import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { serialize } from 'node:v8'
import { afterAll, describe, expect, it } from 'vitest'
import { readGitHubDesktopPaths } from './github-desktop-recents'
import { logFile, type FixtureRecord } from './leveldb/leveldb-fixture'

function utf16BigEndian(text: string): Buffer {
    return Buffer.from(text, 'utf16le').swap16()
}

function withLength(text: string): Buffer {
    return Buffer.concat([Buffer.from([text.length]), utf16BigEndian(text)])
}

/** A key prefix for one-byte database, object store and index ids. */
function prefix(databaseId: number, storeId: number, indexId: number): Buffer {
    return Buffer.from([0, databaseId, storeId, indexId])
}

/** A stored record: Chromium's version number, then Blink's header with an empty trailer, then V8's serialization. */
function storedValue(value: unknown): Buffer {
    return Buffer.concat([Buffer.from([1, 0xff, 21, 0xfe]), Buffer.alloc(12), serialize(value)])
}

function numberKey(id: number): Buffer {
    const key = Buffer.alloc(9)
    key[0] = 3
    key.writeDoubleLE(id, 1)
    return key
}

describe('readGitHubDesktopPaths', () => {
    const userData = mkdtempSync(join(tmpdir(), 'gitlantern-github-desktop-'))
    afterAll(() => rmSync(userData, { recursive: true, force: true }))

    let sequence = 1n
    const record = (key: Buffer, value: Buffer): FixtureRecord => ({ key, sequence: sequence++, value })
    const repository = (id: number, fields: object): FixtureRecord =>
        record(
            Buffer.concat([prefix(2, 1, 1), numberKey(id)]),
            storedValue({ gitHubRepositoryID: null, ...fields })
        )

    const indexedDb = join(userData, 'IndexedDB', 'file__0.indexeddb.leveldb')
    mkdirSync(indexedDb, { recursive: true })
    writeFileSync(
        join(indexedDb, '000003.log'),
        logFile([
            record(
                Buffer.concat([
                    prefix(0, 0, 0),
                    Buffer.from([201]),
                    withLength('file__0@1'),
                    withLength('Other')
                ]),
                Buffer.from([1])
            ),
            record(
                Buffer.concat([
                    prefix(0, 0, 0),
                    Buffer.from([201]),
                    withLength('file__0@1'),
                    withLength('Database')
                ]),
                Buffer.from([2])
            ),
            record(Buffer.concat([prefix(2, 0, 0), Buffer.from([50, 1, 0])]), utf16BigEndian('repositories')),
            record(Buffer.concat([prefix(2, 0, 0), Buffer.from([50, 2, 0])]), utf16BigEndian('owners')),
            repository(1, { path: 'C:\\first', missing: false }),
            repository(2, { path: 'C:\\second', missing: false }),
            repository(3, { path: 'C:\\missing', missing: true }),
            repository(4, { path: 'C:\\fourth', missing: false }),
            record(Buffer.concat([prefix(2, 2, 1), numberKey(5)]), storedValue({ path: 'C:\\an-owner' })),
            record(
                Buffer.concat([prefix(1, 1, 1), numberKey(6)]),
                storedValue({ path: 'C:\\other-database' })
            )
        ])
    )

    it('lists the recently selected repositories first, then the others newest first, without missing ones', () => {
        const localStorage = join(userData, 'Local Storage', 'leveldb')
        mkdirSync(localStorage, { recursive: true })
        writeFileSync(
            join(localStorage, '000003.log'),
            logFile([
                record(
                    Buffer.from('_file://\x00\x01recently-selected-repositories', 'latin1'),
                    Buffer.from('\x012,3', 'latin1')
                )
            ])
        )
        expect(readGitHubDesktopPaths(userData)).toEqual(['C:\\second', 'C:\\fourth', 'C:\\first'])
    })
})
