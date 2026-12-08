import { existsSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
    removeOldVersionCopies,
    VERSION_COPY_DAYS,
    versionCopyName,
    writeVersionCopy
} from './version-copies'

const DAY_MS = 24 * 60 * 60 * 1000

let folder: string

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'gitlantern-versions-'))
})

afterEach(async () => {
    await removeOldVersionCopies(folder, Date.now() + 2 * VERSION_COPY_DAYS * DAY_MS)
    rmSync(folder, { recursive: true, force: true })
})

describe('versionCopyName', () => {
    it('puts the short hash before the extension', () => {
        expect(versionCopyName('src/app.ts', 'a1b2c3d')).toBe('app.a1b2c3d.ts')
        expect(versionCopyName('Makefile', 'a1b2c3d')).toBe('Makefile.a1b2c3d')
        expect(versionCopyName('.env', 'a1b2c3d')).toBe('.env.a1b2c3d')
    })
})

describe('writeVersionCopy', () => {
    it('writes a read-only copy and keeps one that is already there', async () => {
        const copyPath = await writeVersionCopy(folder, 'src/app.ts', 'a1b2c3d', Buffer.from('one'))
        expect(basename(copyPath)).toBe('app.a1b2c3d.ts')
        expect(readFileSync(copyPath, 'utf8')).toBe('one')
        expect(statSync(copyPath).mode & 0o222).toBe(0)

        expect(await writeVersionCopy(folder, 'src/app.ts', 'a1b2c3d', Buffer.from('one'))).toBe(copyPath)
    })

    it('keeps files with the same name in different folders apart', async () => {
        const first = await writeVersionCopy(folder, 'src/index.ts', 'a1b2c3d', Buffer.from('src'))
        const second = await writeVersionCopy(folder, 'test/index.ts', 'a1b2c3d', Buffer.from('test'))
        expect(dirname(first)).not.toBe(dirname(second))
        expect(readFileSync(second, 'utf8')).toBe('test')
    })
})

describe('removeOldVersionCopies', () => {
    it('deletes read-only copies older than the limit and keeps newer ones', async () => {
        const oldCopy = await writeVersionCopy(folder, 'old.txt', 'a1b2c3d', Buffer.from('old'))
        const newCopy = await writeVersionCopy(folder, 'new.txt', 'a1b2c3d', Buffer.from('new'))
        const eightDaysAgo = new Date(Date.now() - 8 * DAY_MS)
        utimesSync(oldCopy, eightDaysAgo, eightDaysAgo)

        await removeOldVersionCopies(folder, Date.now())

        expect(existsSync(oldCopy)).toBe(false)
        expect(existsSync(dirname(oldCopy))).toBe(false)
        expect(existsSync(newCopy)).toBe(true)
    })

    it('does nothing when the folder is missing', async () => {
        await expect(removeOldVersionCopies(join(folder, 'missing'), Date.now())).resolves.toBeUndefined()
    })
})
