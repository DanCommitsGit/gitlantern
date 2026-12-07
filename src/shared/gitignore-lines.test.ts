import { describe, expect, it } from 'vitest'
import { ignoreLinesOf, isIgnoreLine } from './gitignore-lines'

const linesOf = (path: string): string[] => ignoreLinesOf(path).map((ignoreLine) => ignoreLine.line)

describe('ignoreLinesOf', () => {
    it('offers the file, its extension and its folder', () => {
        expect(ignoreLinesOf('src/debug.log')).toEqual([
            { line: '/src/debug.log', description: 'This file' },
            { line: '*.log', description: 'All .log files' },
            { line: '/src/', description: 'This folder' }
        ])
    })

    it('leaves out the folder at the top and the extension when there is none', () => {
        expect(linesOf('debug.log')).toEqual(['/debug.log', '*.log'])
        expect(linesOf('tools/Makefile')).toEqual(['/tools/Makefile', '/tools/'])
        expect(linesOf('.env')).toEqual(['/.env'])
        expect(linesOf('notes.')).toEqual(['/notes.'])
    })

    it('escapes characters git would read as a pattern', () => {
        expect(linesOf('a[1]*?.txt')).toEqual(['/a\\[1]\\*\\?.txt', '*.txt'])
        expect(linesOf('#notes')).toEqual(['/#notes'])
        expect(linesOf('back\\slash ')).toEqual(['/back\\\\slash\\ '])
    })
})

describe('isIgnoreLine', () => {
    it('accepts one line of text', () => {
        expect(isIgnoreLine('/src/debug.log')).toBe(true)
    })

    it('refuses empty text and line breaks', () => {
        expect(isIgnoreLine('')).toBe(false)
        expect(isIgnoreLine('  ')).toBe(false)
        expect(isIgnoreLine('a\nb')).toBe(false)
        expect(isIgnoreLine('a\r')).toBe(false)
    })
})
