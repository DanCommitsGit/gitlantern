import { describe, expect, it } from 'vitest'
import { normalizeConfigKey } from '../../../shared/git-config-keys'
import { COMMON_SETTINGS } from './common-settings'
import { plainSettingName } from './plain-setting-name'
import { SETTING_NAMES } from './setting-names'

describe('plainSettingName', () => {
    it('gives the Common page label, or else the name of the key', () => {
        expect(plainSettingName('push.default')).toBe('Branch to push to')
        expect(plainSettingName('add.ignoreErrors')).toBe(SETTING_NAMES['add.ignoreErrors'])
    })

    it('gives an instance the name of its documented key', () => {
        expect(plainSettingName('remote.origin.url', 'remote.<name>.url')).toBe('URL of a remote')
    })

    it('ignores the letter case of the section and variable', () => {
        expect(plainSettingName('Add.IGNOREERRORS')).toBe(plainSettingName('add.ignoreErrors'))
        expect(plainSettingName('USER.Name')).toBe('Name')
    })

    it('has no name for an unknown key', () => {
        expect(plainSettingName('mytool.setting')).toBeUndefined()
    })
})

describe('SETTING_NAMES', () => {
    const commonKeys = COMMON_SETTINGS.map(({ key }) => normalizeConfigKey(key))

    it('leaves the keys of the Common page to COMMON_SETTINGS', () => {
        const repeated = Object.keys(SETTING_NAMES).filter((key) =>
            commonKeys.includes(normalizeConfigKey(key))
        )

        expect(repeated).toEqual([])
    })

    it('shares a name only between spellings of one setting', () => {
        const keysByName = new Map<string, string[]>()
        const named = [
            ...Object.entries(SETTING_NAMES),
            ...COMMON_SETTINGS.map(({ key, label }) => [key, label] as const)
        ]
        for (const [key, name] of named) {
            keysByName.set(name.toLowerCase(), [...(keysByName.get(name.toLowerCase()) ?? []), key])
        }

        const shared = [...keysByName.values()]
            .filter((keys) => keys.length > 1)
            .map((keys) => keys.toSorted().join(' '))
            .toSorted()

        expect(shared).toEqual([
            'alias.* alias.*.command',
            'color.status.added color.status.updated',
            'core.commentChar core.commentString'
        ])
    })
})
