import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { existingPaths, resolveInsideFolder } from './repository-files'

let folder: string

beforeEach(() => {
    folder = mkdtempSync(join(tmpdir(), 'gitlantern-files-'))
})

afterEach(() => {
    rmSync(folder, { recursive: true, force: true })
})

describe('resolveInsideFolder', () => {
    it('resolves paths inside the folder', () => {
        expect(resolveInsideFolder(folder, 'src/app.ts')).toBe(join(folder, 'src', 'app.ts'))
        expect(resolveInsideFolder(folder, '..name')).toBe(join(folder, '..name'))
    })

    it('refuses paths that lead outside the folder or to the folder itself', () => {
        const otherDrive = process.platform === 'win32' ? ['C:/Windows/win.ini'] : []
        for (const path of ['../x', 'src/../../x', '', '.', '/etc/passwd', ...otherDrive]) {
            expect(() => resolveInsideFolder(folder, path), path).toThrow("isn't inside the repository")
        }
    })
})

describe('existingPaths', () => {
    it('keeps the paths that exist now', () => {
        mkdirSync(join(folder, 'src'))
        writeFileSync(join(folder, 'src', 'app.ts'), '')
        expect(existingPaths(folder, ['src/app.ts', 'src/gone.ts'])).toEqual(['src/app.ts'])
    })
})
