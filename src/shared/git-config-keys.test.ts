import { describe, expect, it } from 'vitest'
import {
    displayConfigKey,
    fillPlaceholders,
    hasHiddenCredentials,
    isMultiValuedKey,
    isValidConfigKey,
    maskedConfigValue,
    matchDocumentedKey,
    normalizeConfigKey,
    placeholderLabel,
    placeholdersOf,
    sectionOf
} from './git-config-keys'

describe('isValidConfigKey', () => {
    it.each(['core.editor', 'remote.origin.url', 'url.https://x.com/.insteadOf', 'alias.co', 'a-b.c-d'])(
        'accepts %s',
        (key) => expect(isValidConfigKey(key)).toBe(true)
    )

    it.each([
        '',
        'core',
        '.editor',
        'core.',
        '-c.x',
        'core.1x',
        'core.ed itor',
        'co re.x',
        'core\0.x',
        'core.sub\nsection.name',
        'core.na\nme',
        'alias.*'
    ])('rejects %j', (key) => expect(isValidConfigKey(key)).toBe(false))
})

describe('normalizeConfigKey and sectionOf', () => {
    it('lowercases the section and variable and keeps the subsection', () => {
        expect(normalizeConfigKey('Remote.Origin-A.PushURL')).toBe('remote.Origin-A.pushurl')
        expect(sectionOf('Remote.origin.url')).toBe('remote')
    })
})

describe('matchDocumentedKey', () => {
    const documented = [
        'core.autocrlf',
        'remote.<name>.url',
        'alias.*',
        'alias.*.command',
        'color.branch.<slot>',
        'color.branch',
        'credential.<url>.*',
        'credential.helper',
        'fetch.fsck.<msg-id>',
        'extensions.*',
        'extensions.worktreeConfig'
    ]

    it('matches a key by its name in any case', () => {
        expect(matchDocumentedKey('core.autoCRLF', documented)).toBe('core.autocrlf')
    })

    it('matches an instance of a key with a placeholder in the subsection or the variable', () => {
        expect(matchDocumentedKey('remote.origin.url', documented)).toBe('remote.<name>.url')
        expect(matchDocumentedKey('remote.a.b.url', documented)).toBe('remote.<name>.url')
        expect(matchDocumentedKey('alias.co', documented)).toBe('alias.*')
        expect(matchDocumentedKey('alias.co.command', documented)).toBe('alias.*.command')
        expect(matchDocumentedKey('color.branch.current', documented)).toBe('color.branch.<slot>')
        expect(matchDocumentedKey('fetch.fsck.badDate', documented)).toBe('fetch.fsck.<msg-id>')
    })

    it('prefers the key with the fewest placeholders', () => {
        expect(matchDocumentedKey('credential.https://x.com.helper', documented)).toBe('credential.<url>.*')
        expect(matchDocumentedKey('credential.helper', documented)).toBe('credential.helper')
        expect(matchDocumentedKey('extensions.worktreeconfig', documented)).toBe('extensions.worktreeConfig')
        expect(matchDocumentedKey('extensions.other', documented)).toBe('extensions.*')
    })

    it('finds nothing for a key that is not documented', () => {
        expect(matchDocumentedKey('mytool.setting', documented)).toBeNull()
        expect(matchDocumentedKey('remote.url', documented)).toBeNull()
        expect(matchDocumentedKey('core', documented)).toBeNull()
    })
})

describe('placeholders', () => {
    it('lists the placeholders of a documented key and builds a key from their values', () => {
        expect(placeholdersOf('remote.<name>.url')).toEqual(['<name>'])
        expect(placeholdersOf('credential.<url>.*')).toEqual(['<url>', '*'])
        expect(placeholdersOf('core.editor')).toEqual([])
        expect(placeholderLabel('<name>')).toBe('name')
        expect(placeholderLabel('*')).toBe('name')
        expect(fillPlaceholders('remote.<name>.url', ['origin'])).toBe('remote.origin.url')
        expect(fillPlaceholders('alias.*', ['co'])).toBe('alias.co')
        expect(fillPlaceholders('credential.<url>.*', ['https://x.com', 'helper'])).toBe(
            'credential.https://x.com.helper'
        )
    })
})

describe('displayConfigKey', () => {
    it('spells the section and variable as the documented key does', () => {
        expect(displayConfigKey('core.autocrlf', 'core.autoCRLF')).toBe('core.autoCRLF')
        expect(displayConfigKey('remote.origin.pushurl', 'remote.<name>.pushurl')).toBe(
            'remote.origin.pushurl'
        )
        expect(displayConfigKey('alias.co', 'alias.*')).toBe('alias.co')
        expect(displayConfigKey('my.key', null)).toBe('my.key')
    })
})

describe('isMultiValuedKey', () => {
    it('is true for keys git reads every value of', () => {
        expect(isMultiValuedKey('remote.origin.fetch')).toBe(true)
        expect(isMultiValuedKey('credential.helper')).toBe(true)
        expect(isMultiValuedKey('http.https://x.com.extraheader')).toBe(true)
        expect(isMultiValuedKey('user.name')).toBe(false)
    })
})

describe('maskedConfigValue', () => {
    it('hides credentials in a URL', () => {
        expect(maskedConfigValue('remote.origin.url', 'https://me:token@example.com/r.git')).toBe(
            'https://***@example.com/r.git'
        )
        expect(maskedConfigValue('remote.origin.url', 'https://example.com/r.git')).toBe(
            'https://example.com/r.git'
        )
    })

    it('hides the whole value of a header and of a credential user name or password', () => {
        expect(maskedConfigValue('http.extraheader', 'Authorization: Bearer abc')).toBe('***')
        expect(maskedConfigValue('http.https://x.com.extraHeader', 'Authorization: Bearer abc')).toBe('***')
        expect(maskedConfigValue('credential.username', 'me')).toBe('***')
        expect(maskedConfigValue('credential.https://x.com.password', 'secret')).toBe('***')
        expect(maskedConfigValue('credential.helper', 'store')).toBe('store')
        expect(maskedConfigValue('http.extraheader', '')).toBe('')
    })

    it('says whether a value has something to hide', () => {
        expect(hasHiddenCredentials('credential.username', 'me')).toBe(true)
        expect(hasHiddenCredentials('user.name', 'me')).toBe(false)
    })
})
