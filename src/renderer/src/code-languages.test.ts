import { describe, expect, it } from 'vitest'
import { languageOf } from './code-languages'

describe('languageOf', () => {
    it('finds the language from the extension or the file name', () => {
        expect(languageOf('src/app.tsx')).toBe('tsx')
        expect(languageOf('Dockerfile')).toBe('dockerfile')
    })

    it('maps extensions that are not language ids, such as .h and .editorconfig', () => {
        expect(languageOf('include/parser.h')).toBe('cpp')
        expect(languageOf('.editorconfig')).toBe('ini')
    })

    it('finds none for plain text or an unknown name', () => {
        expect(languageOf('notes.txt')).toBeNull()
        expect(languageOf('README')).toBeNull()
    })
})
