import { describe, expect, it } from 'vitest'
import { shortenForLog, withoutUrlCredentials } from './log-text'

describe('shortenForLog', () => {
    it('keeps text within the limit', () => {
        expect(shortenForLog('abc', 3)).toBe('abc')
    })

    it('cuts longer text and marks the cut', () => {
        expect(shortenForLog('abcd', 3)).toBe('abc…')
    })
})

describe('withoutUrlCredentials', () => {
    it.each([
        ['git clone https://name:token@example.com/repo.git', 'git clone https://***@example.com/repo.git'],
        ['fatal: ssh://git@example.com:22/repo', 'fatal: ssh://***@example.com:22/repo'],
        ['https://example.com/a@b', 'https://example.com/a@b'],
        ['git@example.com:repo.git', 'git@example.com:repo.git']
    ])('turns %s into %s', (text, expected) => {
        expect(withoutUrlCredentials(text)).toBe(expected)
    })
})
