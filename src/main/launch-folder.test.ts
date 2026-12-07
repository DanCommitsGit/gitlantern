import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, parse } from 'node:path'
import { afterAll, describe, expect, it } from 'vitest'
import { folderOfLaunchData, launchFolderOf, programArgumentsOf } from './launch-folder'

describe('programArgumentsOf', () => {
    it('drops the program in a packaged build', () => {
        expect(programArgumentsOf(['GitLantern.exe', 'C:\\repo'], false)).toEqual(['C:\\repo'])
    })

    it('drops the program and the script in dev, even after Electron flags', () => {
        expect(programArgumentsOf(['electron.exe', '.', 'C:\\repo'], true)).toEqual(['C:\\repo'])
        expect(
            programArgumentsOf(
                ['electron.exe', '--inspect=0', 'C:\\app', '--user-data-dir=C:\\profile'],
                true
            )
        ).toEqual(['--user-data-dir=C:\\profile'])
    })
})

describe('launchFolderOf', () => {
    const folder = mkdtempSync(join(tmpdir(), 'gitlantern-launch-'))
    const file = join(folder, 'file.txt')
    writeFileSync(file, '')
    afterAll(() => rmSync(folder, { recursive: true, force: true }))

    it('returns a folder that exists', () => {
        expect(launchFolderOf([folder])).toBe(folder)
    })

    it('skips flags such as the one the installer passes after an update', () => {
        expect(launchFolderOf(['--updated', folder])).toBe(folder)
        expect(launchFolderOf(['--updated'])).toBeNull()
    })

    it('returns null for no arguments, a relative path, a file or a missing folder', () => {
        expect(launchFolderOf([])).toBeNull()
        expect(launchFolderOf(['relative'])).toBeNull()
        expect(launchFolderOf([file])).toBeNull()
        expect(launchFolderOf([join(folder, 'missing')])).toBeNull()
    })

    it.runIf(process.platform === 'win32')('repairs a drive root whose closing quote was escaped', () => {
        const driveRoot = parse(folder).root
        expect(launchFolderOf([driveRoot.replace(/\\$/, '"')])).toBe(driveRoot)
    })
})

describe('folderOfLaunchData', () => {
    const folder = mkdtempSync(join(tmpdir(), 'gitlantern-launch-data-'))
    afterAll(() => rmSync(folder, { recursive: true, force: true }))

    it('returns the folder a second launch passed', () => {
        expect(folderOfLaunchData({ launchFolder: folder })).toBe(folder)
    })

    it('returns null when the data holds no folder that exists', () => {
        expect(folderOfLaunchData(undefined)).toBeNull()
        expect(folderOfLaunchData({ launchFolder: null })).toBeNull()
        expect(folderOfLaunchData({ launchFolder: 7 })).toBeNull()
        expect(folderOfLaunchData({ launchFolder: join(folder, 'missing') })).toBeNull()
    })
})
