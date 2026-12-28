import { describe, expect, it, vi } from 'vitest'
import { withSshHostName } from './ssh-host'

const readHostName = vi.fn(async (alias: string) => (alias === 'work' ? 'git.example.com' : alias))

describe('withSshHostName', () => {
    it.each([
        ['work:team/app.git', 'git.example.com:team/app.git'],
        ['git@work:work/app.git', 'git@git.example.com:work/app.git'],
        ['ssh://work@work:2222/team/app.git', 'ssh://work@git.example.com:2222/team/app.git']
    ])('replaces the alias in %s', async (url, expected) => {
        expect(await withSshHostName(url, readHostName)).toBe(expected)
    })

    it.each([
        'https://work/team/app.git',
        'git@github.com:team/app.git',
        'C:\\repos\\app',
        'hg::work:team/app',
        '-oProxyCommand=x:team/app'
    ])("doesn't ask ssh about %s", async (url) => {
        readHostName.mockClear()

        expect(await withSshHostName(url, readHostName)).toBe(url)
        expect(readHostName).not.toHaveBeenCalled()
    })

    it('keeps the URL when ssh gives no host', async () => {
        expect(await withSshHostName('work:team/app', async () => null)).toBe('work:team/app')
    })
})
