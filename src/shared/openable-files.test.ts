import { describe, expect, it } from 'vitest'
import { isOpenableFile } from './openable-files'

describe('isOpenableFile', () => {
    it('allows document types in upper or lower case', () => {
        expect(isOpenableFile('README.md')).toBe(true)
        expect(isOpenableFile('src/app.ts')).toBe(true)
        expect(isOpenableFile('docs/Logo.PNG')).toBe(true)
    })

    it('refuses types the system would run', () => {
        expect(isOpenableFile('build.bat')).toBe(false)
        expect(isOpenableFile('scripts/setup.ps1')).toBe(false)
        expect(isOpenableFile('index.js')).toBe(false)
        expect(isOpenableFile('script.jsx')).toBe(false)
        expect(isOpenableFile('tool.py')).toBe(false)
        expect(isOpenableFile('report.md.exe')).toBe(false)
    })

    it('refuses files with no extension, including dot files', () => {
        expect(isOpenableFile('Makefile')).toBe(false)
        expect(isOpenableFile('.env')).toBe(false)
        expect(isOpenableFile('folder.md/run')).toBe(false)
    })
})
