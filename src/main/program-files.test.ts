import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runsWhenOpened } from './program-files'

describe('runsWhenOpened', () => {
    let folder: string

    beforeEach(() => {
        folder = mkdtempSync(join(tmpdir(), 'program-files-'))
    })

    afterEach(() => {
        rmSync(folder, { recursive: true, force: true })
    })

    function file(name: string): string {
        const path = join(folder, name)
        writeFileSync(path, 'x\n')
        return path
    }

    it('counts the types in PATHEXT and shortcuts on Windows', async () => {
        expect(await runsWhenOpened(file('build.CMD'), 'win32', '.COM;.EXE;.CMD;.JS')).toBe(true)
        expect(await runsWhenOpened(file('setup.js'), 'win32', '.COM;.EXE;.CMD;.JS')).toBe(true)
        expect(await runsWhenOpened(file('link.lnk'), 'win32', '')).toBe(true)
        expect(await runsWhenOpened(file('notes.txt'), 'win32', '.COM;.EXE;.CMD;.JS')).toBe(false)
        expect(await runsWhenOpened(file('Makefile'), 'win32', '.COM;.EXE;.CMD;.JS')).toBe(false)
    })

    it('counts launcher types elsewhere, but not types only Windows runs', async () => {
        expect(await runsWhenOpened(file('run.command'), 'darwin')).toBe(true)
        expect(await runsWhenOpened(file('app.desktop'), 'linux')).toBe(true)
        expect(await runsWhenOpened(file('build.cmd'), 'linux')).toBe(false)
    })

    // Windows doesn't keep an executable bit.
    it.skipIf(process.platform === 'win32')('counts an executable file on macOS and Linux', async () => {
        const script = file('deploy')
        chmodSync(script, 0o755)

        expect(await runsWhenOpened(script, 'darwin')).toBe(true)
        expect(await runsWhenOpened(file('readme'), 'linux')).toBe(false)
    })
})
