import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { STYLE_PACKAGES } from './open-source-notices'

function sourceFiles(folder: string): string[] {
    return readdirSync(folder, { withFileTypes: true }).flatMap((entry) =>
        entry.isDirectory() ? sourceFiles(join(folder, entry.name)) : [join(folder, entry.name)]
    )
}

// The bundler reports packages imported from code, but not CSS or font packages.
function importedStylePackages(): string[] {
    const imports = sourceFiles('src/renderer').flatMap((filePath) => {
        const source = readFileSync(filePath, 'utf8')
        const cssImports = filePath.endsWith('.css') ? [...source.matchAll(/@import '([^.'][^']*)'/g)] : []
        const fontImports = [...source.matchAll(/import '(@fontsource[^']*)'/g)]
        return [...cssImports, ...fontImports].map((match) => match[1])
    })
    const packageNames = imports.map((specifier) =>
        specifier
            .split('/')
            .slice(0, specifier.startsWith('@') ? 2 : 1)
            .join('/')
    )
    return [...new Set(packageNames)]
}

describe('STYLE_PACKAGES', () => {
    it('names every package the window uses through CSS or fonts', () => {
        expect(importedStylePackages().sort()).toEqual([...STYLE_PACKAGES].sort())
    })
})
