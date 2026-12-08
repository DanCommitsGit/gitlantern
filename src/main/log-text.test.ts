import { describe, expect, it } from 'vitest'
import { shortenForLog } from './log-text'

describe('shortenForLog', () => {
    it('keeps text within the limit', () => {
        expect(shortenForLog('abc', 3)).toBe('abc')
    })

    it('cuts longer text and marks the cut', () => {
        expect(shortenForLog('abcd', 3)).toBe('abc…')
    })
})
