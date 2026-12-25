import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { readGitCommandDocs } from './git-command-docs'

const root = resolve(import.meta.dirname, '../../..')

function readProjectFile(path: string): string {
    return readFileSync(resolve(root, path), 'utf8')
}

describe('resources/git-command-docs.json', () => {
    const shipped = readGitCommandDocs(resolve(root, 'resources/git-command-docs.json'))

    it('is for the git version that dugite downloads', () => {
        const builds = JSON.parse(readProjectFile('node_modules/dugite/script/embedded-git.json')) as Record<
            string,
            { url: string }
        >
        const tag = /\/releases\/download\/v([^/]+)\//.exec(builds['win32-x64'].url)?.[1]

        expect(tag).toBeDefined()
        expect(shipped?.gitVersion).toBe(tag)
        expect(shipped?.license).toBe('GPL-2.0-only')
        expect(readProjectFile('src/main/git-source-offer.txt')).toContain('resources/git-command-docs.json')
    })

    it('describes commands and their options', () => {
        expect(Object.keys(shipped?.commands ?? {}).length).toBeGreaterThan(100)
        expect(shipped?.commands['push'].summary).toBeTruthy()
        expect(shipped?.commands['push'].options.some((option) => option.names.includes('-f'))).toBe(true)
        expect(shipped?.commands['log'].options.some((option) => option.names.includes('--graph'))).toBe(true)
    })

    it('returns null for a missing file', () => {
        expect(readGitCommandDocs(resolve(root, 'missing/git-command-docs.json'))).toBeNull()
    })
})
