import { describe, expect, it } from 'vitest'
import { matchingChoice, type ChoiceSetting } from './common-setting-values'
import { COMMON_SETTINGS } from './common-settings'

function setting(key: string): ChoiceSetting {
    return COMMON_SETTINGS.find((candidate) => candidate.key === key) as ChoiceSetting
}

function matched(key: string, value: string, hasNoValue?: true): string | null {
    return matchingChoice(setting(key), { name: key.toLowerCase(), value, hasNoValue })?.value ?? null
}

describe('matchingChoice', () => {
    it("reads booleans in git's spellings and any letter case", () => {
        for (const value of ['true', 'YES', 'On', '1', '2']) {
            expect(matched('fetch.prune', value)).toBe('true')
        }
        for (const value of ['false', 'No', 'OFF', '0', '']) {
            expect(matched('fetch.prune', value)).toBe('false')
        }
        expect(matched('fetch.prune', '', true)).toBe('true')
        expect(matched('fetch.prune', 'maybe')).toBeNull()
    })

    it('reads input or a boolean for line endings', () => {
        expect(matched('core.autocrlf', 'Input')).toBe('input')
        expect(matched('core.autocrlf', 'yes')).toBe('true')
        expect(matched('core.autocrlf', '', true)).toBe('true')
        expect(matched('core.autocrlf', 'inputs')).toBeNull()
    })

    it('needs the exact spelling for other keys, and takes tracking as upstream', () => {
        expect(matched('gpg.format', 'ssh')).toBe('ssh')
        expect(matched('gpg.format', 'SSH')).toBeNull()
        expect(matched('gpg.format', '', true)).toBeNull()
        expect(matched('push.default', 'tracking')).toBe('upstream')
        expect(matched('push.default', 'Simple')).toBeNull()
    })
})
