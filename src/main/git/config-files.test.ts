import { describe, expect, it } from 'vitest'
import { chooseSystemFile } from './config-files'

const INCLUDED_FILE = '/app/git/etc/gitconfig'

function choose(
    platform: NodeJS.Platform,
    { installed = null, reported = null, listed = null }: Record<string, string | null> = {}
): string | null {
    return chooseSystemFile({
        installed,
        reported,
        listed,
        platform,
        isInIncludedGit: (path) => path === INCLUDED_FILE
    })
}

describe('chooseSystemFile', () => {
    it("takes the installed git's file first", () => {
        expect(choose('win32', { installed: 'C:\\Git\\etc\\gitconfig', reported: INCLUDED_FILE })).toBe(
            'C:/Git/etc/gitconfig'
        )
        expect(choose('darwin', { installed: '/opt/homebrew/etc/gitconfig' })).toBe(
            '/opt/homebrew/etc/gitconfig'
        )
    })

    it('takes the file the git in use names, unless it is the included one', () => {
        expect(choose('linux', { reported: '/usr/local/etc/gitconfig' })).toBe('/usr/local/etc/gitconfig')
        expect(choose('win32', { listed: 'C:/Git/etc/gitconfig' })).toBe('C:/Git/etc/gitconfig')
    })

    it.each(['darwin', 'linux'] as const)('falls back to /etc/gitconfig on %s', (platform) => {
        expect(choose(platform, { reported: INCLUDED_FILE })).toBe('/etc/gitconfig')
        expect(choose(platform)).toBe('/etc/gitconfig')
    })

    it('has no file on Windows when only the included git has one', () => {
        expect(choose('win32', { reported: INCLUDED_FILE, listed: INCLUDED_FILE })).toBeNull()
    })
})
