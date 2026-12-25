import { describe, expect, it } from 'vitest'
import { gitCommandRow } from './typed-command-rows'

describe('gitCommandRow', () => {
    const command = (name: string): { name: string; description: string; isAlias: boolean } => ({
        name,
        description: "git's sentence",
        isAlias: false
    })

    it("explains a command in the app's words, or else git's", () => {
        const commands = [command('bisect'), command('fsck-objects')]
        expect(gitCommandRow(commands, 'bisect')?.explanation).toBe('Find the commit that introduced a bug')
        expect(gitCommandRow(commands, 'fsck-objects')?.explanation).toBe("git's sentence")
    })
})
