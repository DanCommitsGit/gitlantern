import { describe, expect, it } from 'vitest'
import type { GitConfigEntry } from '../../../shared/git-config'
import { plainConfigError, scopeLabel, sourceText } from './config-text'

const entry = (overrides: Partial<GitConfigEntry>): GitConfigEntry => ({
    scope: 'global',
    file: 'C:/Users/me/.gitconfig',
    isIncluded: false,
    name: 'user.name',
    value: 'Ann',
    ...overrides
})

describe('sourceText', () => {
    it('names the scope, the include file or the command line', () => {
        expect(sourceText(entry({}))).toBe('from Global')
        expect(sourceText(entry({ scope: 'local' }))).toBe('from Local')
        expect(sourceText(entry({ isIncluded: true, file: 'C:/Users/me/work/team.config' }))).toBe(
            'from team.config'
        )
        expect(sourceText(entry({ scope: 'command', file: null }))).toBe('from the command line')
        expect(scopeLabel('worktree')).toBe('Worktree')
    })
})

describe('plainConfigError', () => {
    it.each([
        ['error: could not lock config file C:/Program Files/Git/etc/gitconfig: Permission denied'],
        ['error: could not lock config file /etc/gitconfig: Permission denied'],
        ['error: could not write config file C:/x: Access is denied.']
    ])('says GitLantern can not change a file git can not write: %s', (output) => {
        expect(plainConfigError(output)).toBe("GitLantern can't change this file.")
    })

    it('puts the other messages in plain words', () => {
        expect(plainConfigError('error: invalid key: a b')).toBe("Git doesn't accept that name.")
        expect(plainConfigError('error: key does not contain a section: abc')).toBe(
            "Git doesn't accept that name."
        )
        expect(
            plainConfigError(
                'warning: a.b has multiple values\nerror: cannot overwrite multiple values with a single value'
            )
        ).toBe('This setting has several values. Change one of them, or add another.')
        expect(plainConfigError('')).toBe("Git couldn't make that change.")
        expect(plainConfigError('fatal: unable to read config file /x: No such file or directory')).toBe(
            'unable to read config file /x: No such file or directory'
        )
    })
})
