import { describe, expect, it } from 'vitest'
import { textForShell } from './shell-text'

const windows = { platform: 'win32' }

describe('textForShell', () => {
    it.each([
        ['git add src\\app.txt', 'git add src\\\\app.txt'],
        ["git add 'a\\b'", "git add 'a\\b'"],
        ['git commit -m "a \\"b\\" \\$c \\`d"', 'git commit -m "a \\"b\\" \\$c \\`d"'],
        ['git log # src\\app', 'git log # src\\app']
    ])('writes %s for Windows', (text, expected) => {
        expect(textForShell(text, windows)).toBe(expected)
    })

    it('changes nothing elsewhere', () => {
        expect(textForShell('git add src\\app.txt', { platform: 'linux' })).toBe('git add src\\app.txt')
    })
})
