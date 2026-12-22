import { describe, expect, it } from 'vitest'
import { hasSameValues, planRevert, writableValue } from './config-revert'

describe('planRevert', () => {
    it('sets a value back, and unsets a key that was not set', () => {
        expect(planRevert(['old'], ['new'])).toEqual([{ kind: 'set', value: 'old' }])
        expect(planRevert([], ['new'])).toEqual([{ kind: 'unset' }])
    })

    it('adds a key back that was removed', () => {
        expect(planRevert(['old'], [])).toEqual([{ kind: 'add', value: 'old' }])
    })

    it('removes the values that were added and adds back the ones that were removed or changed', () => {
        expect(planRevert(['a', 'b'], ['b', 'c', 'd'])).toEqual([
            { kind: 'remove-value', value: 'c' },
            { kind: 'remove-value', value: 'd' },
            { kind: 'add', value: 'a' }
        ])
        expect(planRevert([], ['a', 'b'])).toEqual([
            { kind: 'remove-value', value: 'a' },
            { kind: 'remove-value', value: 'b' }
        ])
    })

    it('does nothing when the values are the same', () => {
        expect(planRevert(['a', 'a', 'b'], ['b', 'a', 'a'])).toEqual([])
    })
})

describe('hasSameValues', () => {
    it('compares the values whatever their order', () => {
        expect(hasSameValues(['a', 'b'], ['b', 'a'])).toBe(true)
        expect(hasSameValues(['a'], ['a', 'a'])).toBe(false)
        expect(hasSameValues([], [])).toBe(true)
    })
})

describe('writableValue', () => {
    it('writes true for a key that had no value, and keeps an empty value', () => {
        expect(writableValue({ value: '', hasNoValue: true })).toBe('true')
        expect(writableValue({ value: '' })).toBe('')
    })
})
