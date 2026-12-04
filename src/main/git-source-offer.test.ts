import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

function readProjectFile(path: string): string {
    return readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')
}

describe('git-source-offer.txt', () => {
    it('links the dugite-native release that dugite downloads for win32-x64', () => {
        const builds = JSON.parse(readProjectFile('node_modules/dugite/script/embedded-git.json')) as Record<
            string,
            { url: string }
        >
        const tag = /\/releases\/download\/(v[^/]+)\//.exec(builds['win32-x64'].url)?.[1]

        expect(tag).toBeDefined()
        expect(readProjectFile('src/main/git-source-offer.txt')).toContain(
            `https://github.com/desktop/dugite-native/tree/${tag}`
        )
    })
})
